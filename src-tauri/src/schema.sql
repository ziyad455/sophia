CREATE TABLE state (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 active INTEGER NOT NULL CHECK(active IN (0,1)),
 revision INTEGER NOT NULL,
 redo INTEGER CHECK(redo IN (0,1)),
 automatic INTEGER NOT NULL DEFAULT 1
);
INSERT INTO state VALUES(1,0,0,NULL,1);
CREATE TABLE records (
 slot INTEGER NOT NULL CHECK(slot IN (0,1)),
 kind TEXT NOT NULL CHECK(kind IN ('books','notes','highlights','bookmarks','settings','tracks')),
 id TEXT NOT NULL CHECK(length(id) BETWEEN 1 AND 80 AND id NOT GLOB '*[^A-Za-z0-9-]*'),
 body TEXT NOT NULL CHECK(json_valid(body) AND json_extract(body,'$.id') IS id),
 owner TEXT GENERATED ALWAYS AS (CASE kind WHEN 'bookmarks' THEN body->>'bookId'
 WHEN 'notes' THEN body->>'userBookId' WHEN 'highlights' THEN body->>'userBookId' END),
 media TEXT GENERATED ALWAYS AS (CASE WHEN kind IN ('books','tracks') THEN body->>'mediaId' END),
 PRIMARY KEY(slot,kind,id),
 CHECK(kind NOT IN ('bookmarks','notes','highlights') OR owner IS NOT NULL),
 CHECK(kind NOT IN ('books','tracks') OR media IS NOT NULL)
);
CREATE INDEX by_owner ON records(slot,owner);
CREATE INDEX by_media ON records(media);
PRAGMA user_version=1;
