use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub type Outcome<T> = Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Region {
    pub page_number: u32,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub page_width: f64,
    pub page_height: f64,
}
impl Region {
    pub fn valid(&self) -> bool {
        self.page_number > 0
            && [
                self.x,
                self.y,
                self.width,
                self.height,
                self.page_width,
                self.page_height,
            ]
            .iter()
            .all(|n| n.is_finite())
            && self.x >= 0.0
            && self.y >= 0.0
            && self.width > 0.0
            && self.height > 0.0
            && self.x + self.width <= self.page_width
            && self.y + self.height <= self.page_height
    }
}
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mark {
    pub id: String,
    pub book_id: String,
    pub quote: Option<String>,
    pub color: String,
    pub regions: Vec<Region>,
}
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Book {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub path: String,
}

pub struct Store {
    pub db: Connection,
}
impl Store {
    pub fn open(path: &Path) -> Outcome<Self> {
        let db = Connection::open(path).map_err(err)?;
        db.execute_batch("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;
          CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY,title TEXT NOT NULL,kind TEXT NOT NULL,path TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS highlights(id TEXT PRIMARY KEY,book_id TEXT NOT NULL REFERENCES books(id),quote TEXT,color TEXT NOT NULL,regions TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS notes(id TEXT PRIMARY KEY,highlight_id TEXT REFERENCES highlights(id) ON DELETE SET NULL,book_id TEXT NOT NULL REFERENCES books(id),content TEXT NOT NULL,regions TEXT NOT NULL);
          CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(id UNINDEXED,book_id UNINDEXED,kind UNINDEXED,body);
          PRAGMA user_version=1;").map_err(err)?;
        Ok(Self { db })
    }
    pub fn add_book(&mut self, b: &Book) -> Outcome<()> {
        let tx = self.db.transaction().map_err(err)?;
        tx.execute(
            "INSERT INTO books VALUES (?1,?2,?3,?4)",
            params![b.id, b.title, b.kind, b.path],
        )
        .map_err(err)?;
        tx.execute(
            "INSERT INTO search_index VALUES (?1,?1,'book',?2)",
            params![b.id, normalize(&b.title)],
        )
        .map_err(err)?;
        tx.commit().map_err(err)
    }
    pub fn books(&self) -> Outcome<Vec<Book>> {
        let mut s = self
            .db
            .prepare("SELECT id,title,kind,path FROM books ORDER BY title LIMIT 1000")
            .map_err(err)?;
        let rows = s
            .query_map([], |r| {
                Ok(Book {
                    id: r.get(0)?,
                    title: r.get(1)?,
                    kind: r.get(2)?,
                    path: r.get(3)?,
                })
            })
            .map_err(err)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(err);
        rows
    }
    pub fn save(&mut self, m: &Mark) -> Outcome<()> {
        if m.id.len() > 100
            || m.book_id.len() > 100
            || m.regions.is_empty()
            || m.regions.len() > 500
            || !m.regions.iter().all(Region::valid)
        {
            return Err("invalid or empty geometry".into());
        }
        if !["gold", "green", "blue"].contains(&m.color.as_str()) {
            return Err("unsupported color".into());
        }
        if m.quote.as_ref().is_some_and(|q| q.len() > 20000) {
            return Err("quotation too long".into());
        }
        let geometry = serde_json::to_string(&m.regions).map_err(err)?;
        let tx = self.db.transaction().map_err(err)?;
        let old: Option<String> = tx
            .query_row("SELECT book_id FROM highlights WHERE id=?1", [&m.id], |r| {
                r.get(0)
            })
            .optional()
            .map_err(err)?;
        if old.is_some_and(|id| id != m.book_id) {
            return Err("highlight belongs to another book".into());
        }
        tx.execute("INSERT INTO highlights VALUES (?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET quote=excluded.quote,color=excluded.color,regions=excluded.regions",params![m.id,m.book_id,m.quote,m.color,geometry]).map_err(err)?;
        tx.execute(
            "UPDATE notes SET regions=?1 WHERE highlight_id=?2",
            params![geometry, m.id],
        )
        .map_err(err)?;
        tx.execute(
            "DELETE FROM search_index WHERE id=?1 AND kind='highlight'",
            [&m.id],
        )
        .map_err(err)?;
        if let Some(q) = &m.quote {
            tx.execute(
                "INSERT INTO search_index VALUES (?1,?2,'highlight',?3)",
                params![m.id, m.book_id, normalize(q)],
            )
            .map_err(err)?;
        }
        tx.commit().map_err(err)
    }
    pub fn marks(&self, book: &str) -> Outcome<Vec<Mark>> {
        let mut s=self.db.prepare("SELECT id,book_id,quote,color,regions FROM highlights WHERE book_id=?1 LIMIT 10000").map_err(err)?;
        let rows = s
            .query_map([book], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Option<String>>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                ))
            })
            .map_err(err)?;
        rows.map(|r| {
            let (id, book_id, quote, color, regions) = r.map_err(err)?;
            Ok(Mark {
                id,
                book_id,
                quote,
                color,
                regions: serde_json::from_str(&regions).map_err(err)?,
            })
        })
        .collect()
    }
    pub fn add_note(&mut self, id: &str, mark: &str, text: &str) -> Outcome<()> {
        if text.is_empty() || text.len() > 40000 {
            return Err("invalid note length".into());
        }
        let tx = self.db.transaction().map_err(err)?;
        let (book, regions): (String, String) = tx
            .query_row(
                "SELECT book_id,regions FROM highlights WHERE id=?1",
                [mark],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(err)?;
        tx.execute(
            "INSERT INTO notes VALUES(?1,?2,?3,?4,?5)",
            params![id, mark, book, text, regions],
        )
        .map_err(err)?;
        tx.execute(
            "INSERT INTO search_index VALUES(?1,?2,'note',?3)",
            params![id, book, normalize(text)],
        )
        .map_err(err)?;
        tx.commit().map_err(err)
    }
    pub fn delete(&mut self, id: &str) -> Outcome<()> {
        let tx = self.db.transaction().map_err(err)?;
        tx.execute(
            "DELETE FROM search_index WHERE id=?1 AND kind='highlight'",
            [id],
        )
        .map_err(err)?;
        tx.execute("DELETE FROM highlights WHERE id=?1", [id])
            .map_err(err)?;
        tx.commit().map_err(err)
    }
    pub fn search(&self, query: &str) -> Outcome<Vec<(String, String, String)>> {
        if query.len() > 500 {
            return Err("query too long".into());
        }
        let normalized = normalize(query);
        if normalized.trim().is_empty() {
            return Ok(Vec::new());
        }
        let escaped = format!("\"{}\"", normalized.replace('"', "\"\""));
        let mut s=self.db.prepare("SELECT id,book_id,kind FROM search_index WHERE search_index MATCH ?1 ORDER BY rank LIMIT 50").map_err(err)?;
        let rows = s
            .query_map([escaped], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(err)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(err);
        rows
    }
    pub fn seed(&mut self) -> Outcome<serde_json::Value> {
        let start = std::time::Instant::now();
        let tx = self.db.transaction().map_err(err)?;
        for i in 0..500 {
            let id = format!("fixture-{i}");
            tx.execute(
                "INSERT OR IGNORE INTO books VALUES(?1,?2,'fixture','')",
                params![id, format!("Fixture book {i} كتاب فلسفة")],
            )
            .map_err(err)?;
        }
        for i in 0..5000 {
            let id = format!("mark-{i}");
            let book = format!("fixture-{}", i % 500);
            let regions="[{\"pageNumber\":1,\"x\":20,\"y\":20,\"width\":100,\"height\":20,\"pageWidth\":600,\"pageHeight\":800}]";
            tx.execute(
                "INSERT OR IGNORE INTO highlights VALUES(?1,?2,?3,'gold',?4)",
                params![id, book, format!("Wisdom {i} فلسفة"), regions],
            )
            .map_err(err)?;
            tx.execute(
                "INSERT OR IGNORE INTO notes VALUES(?1,?2,?3,?4,?5)",
                params![
                    format!("note-{i}"),
                    id,
                    book,
                    format!("Reflection {i} فَلْسَفَة"),
                    regions
                ],
            )
            .map_err(err)?;
        }
        tx.execute("DELETE FROM search_index", []).map_err(err)?;
        tx.execute(
            "INSERT INTO search_index SELECT id,id,'book',title FROM books",
            [],
        )
        .map_err(err)?;
        tx.execute("INSERT INTO search_index SELECT id,book_id,'highlight',quote FROM highlights WHERE quote IS NOT NULL",[]).map_err(err)?;
        let rows = {
            let mut s = tx
                .prepare("SELECT id,book_id,content FROM notes")
                .map_err(err)?;
            let rows = s
                .query_map([], |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                    ))
                })
                .map_err(err)?
                .collect::<Result<Vec<_>, _>>()
                .map_err(err)?;
            rows
        };
        for (id, book, body) in rows {
            tx.execute(
                "INSERT INTO search_index VALUES(?1,?2,'note',?3)",
                params![id, book, normalize(&body)],
            )
            .map_err(err)?;
        }
        tx.commit().map_err(err)?;
        Ok(
            serde_json::json!({"books":500,"highlights":5000,"notes":5000,"elapsedMs":start.elapsed().as_secs_f64()*1000.0}),
        )
    }
}
use rusqlite::OptionalExtension;
/// Experimental search-only normalization. Preserve original stored text.
/// Does not fold Arabic letter variants or implement stemming.
pub fn normalize(text: &str) -> String {
    text.chars()
        .filter(|c| !matches!(*c, '\u{0640}' | '\u{064b}'..='\u{065f}' | '\u{0670}'))
        .flat_map(char::to_lowercase)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn setup() -> Store {
        let mut s = Store::open(Path::new(":memory:")).unwrap();
        s.add_book(&Book {
            id: "b".into(),
            title: "كتاب Wisdom".into(),
            kind: "pdf".into(),
            path: "fixture.pdf".into(),
        })
        .unwrap();
        s
    }
    fn mark() -> Mark {
        Mark {
            id: "h".into(),
            book_id: "b".into(),
            quote: None,
            color: "gold".into(),
            regions: vec![Region {
                page_number: 1,
                x: 10.,
                y: 20.,
                width: 100.,
                height: 15.,
                page_width: 600.,
                page_height: 800.,
            }],
        }
    }
    #[test]
    fn edit_and_delete_preserve_note_and_latest_geometry() {
        let mut s = setup();
        let mut m = mark();
        s.save(&m).unwrap();
        s.add_note("n", "h", "personal reflection").unwrap();
        m.regions[0].y = 40.;
        s.save(&m).unwrap();
        s.delete("h").unwrap();
        let (content, anchor, id): (String, String, Option<String>) =
            s.db.query_row(
                "SELECT content,regions,highlight_id FROM notes WHERE id='n'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(content, "personal reflection");
        assert_eq!(
            serde_json::from_str::<Vec<Region>>(&anchor).unwrap()[0].y,
            40.
        );
        assert!(id.is_none());
    }
    #[test]
    fn invalid_edit_leaves_saved_geometry() {
        let mut s = setup();
        let mut m = mark();
        s.save(&m).unwrap();
        m.regions.clear();
        assert!(s.save(&m).is_err());
        assert_eq!(s.marks("b").unwrap()[0].regions.len(), 1);
    }
    #[test]
    fn rejects_nonfinite_and_out_of_page_regions() {
        let mut m = mark();
        m.regions[0].x = f64::NAN;
        assert!(!m.regions[0].valid());
        m.regions[0].x = 590.;
        assert!(!m.regions[0].valid());
    }
    #[test]
    fn fts_matches_arabic_diacritics_and_english() {
        let mut s = setup();
        s.save(&mark()).unwrap();
        s.add_note("n", "h", "فَلْسَفَة Wisdom").unwrap();
        assert!(!s.search("فلسفة").unwrap().is_empty());
        assert!(!s.search("wisdom").unwrap().is_empty());
        assert!(s.search("unmatched").unwrap().is_empty());
        assert_eq!(normalize("حـرية"), "حرية");
    }
    #[test]
    fn fixture_corpus_has_expected_scale() {
        let mut s = Store::open(Path::new(":memory:")).unwrap();
        s.seed().unwrap();
        for (table, expected) in [("books", 500), ("highlights", 5000), ("notes", 5000)] {
            let count: i64 =
                s.db.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
                    .unwrap();
            assert_eq!(count, expected);
        }
        assert_eq!(s.search("فلسفة").unwrap().len(), 50);
    }
    #[test]
    fn save_reopens_and_schema_version_persists() {
        let p = std::env::temp_dir().join(format!("sophia-test-{}.sqlite", uuid::Uuid::new_v4()));
        {
            let mut s = Store::open(&p).unwrap();
            s.add_book(&Book {
                id: "b".into(),
                title: "test".into(),
                kind: "pdf".into(),
                path: "test.pdf".into(),
            })
            .unwrap();
            s.save(&mark()).unwrap();
        }
        let s = Store::open(&p).unwrap();
        assert_eq!(s.marks("b").unwrap().len(), 1);
        assert_eq!(
            s.db.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
        drop(s);
        std::fs::remove_file(p).unwrap();
    }
}
