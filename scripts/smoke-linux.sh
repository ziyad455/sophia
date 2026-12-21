#!/usr/bin/env bash
# Run from the repository root. The coordinates target a 1280 x 900 virtual screen.
set -euo pipefail
export SOPHIA_BINARY="${1:-$PWD/src-tauri/target/release/sophia}"
test -x "$SOPHIA_BINARY"
profile=$(mktemp -d)
echo "Disposable profile and screenshots in $profile"
export HOME="$profile" XDG_CONFIG_HOME="$profile/config" XDG_DATA_HOME="$profile/data"
export XDG_CACHE_HOME="$profile/cache" XDG_RUNTIME_DIR="$profile/runtime" GDK_BACKEND=x11
unset WAYLAND_DISPLAY
mkdir -m700 "$XDG_RUNTIME_DIR"

python3 - <<'PY'
import json, os, pathlib, shutil, sqlite3, uuid
root = pathlib.Path(os.environ["XDG_DATA_HOME"]) / "io.github.ziyad455.sophia"
(root / "media").mkdir(parents=True)
db = sqlite3.connect(root / "library.sqlite3")
db.executescript(pathlib.Path("src-tauri/src/schema.sql").read_text())
for i, name in enumerate(["english", "arabic", "scanned"]):
    key = str(uuid.uuid4())
    shutil.copyfile(f"frontend/tests/fixtures/{name}.pdf", root / "media" / key)
    row = dict(id=key, mediaId=key, bookId=key, userBookId=key, title=name,
               language="und", currentPage=1, progressPercent=0,
               addedAt=f"2026-12-0{5-i}T00:00:00Z")
    db.execute("INSERT INTO records VALUES(0,'books',?,?)", (key, json.dumps(row)))
db.commit()
PY

dbus-run-session -- xvfb-run -a -s '-screen 0 1280x900x24' bash -eu <<'SESSION'
"$SOPHIA_BINARY" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
capture() { import -window root -resize 800 "$HOME/$1.png"; }
point() { xdotool mousemove "$1" "$2" click 1; sleep 1; }
sleep 5
capture shelf
point 130 280
sleep 3
capture reader
point 1085 28
capture fullscreen
xdotool key Escape
sleep 1
point 1046 28
xdotool mousemove 195 399 mousedown 1
for x in {205..680..10}; do xdotool mousemove "$x" 399; done
xdotool mouseup 1
sleep 1
capture selection
point 550 740
capture highlight
xdotool key Escape
point 43 28
sleep 2
point 1075 43
capture settings
point 430 507
sleep 2
xdotool search --onlyvisible --name "Save" windowfocus || true
xdotool key ctrl+a
xdotool type "$HOME/test.sophia"
xdotool key Return
sleep 3
capture saved
SESSION

python3 - <<'PY'
import hashlib, json, os, pathlib, sqlite3
root = pathlib.Path(os.environ["XDG_DATA_HOME"]) / "io.github.ziyad455.sophia"
db = sqlite3.connect((root / "library.sqlite3").as_uri() + "?mode=ro", uri=True)
assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
with (pathlib.Path.home() / "test.sophia").open("rb") as f:
    manifest = json.loads(f.read(int.from_bytes(f.read(4), "little")))
    assert manifest["version"] == 1
    for kind, count in [("books", 3), ("bookmarks", 1), ("highlights", 1)]:
        rows = manifest["records"][kind]
        assert len(rows) == count, (kind, rows)
        assert [json.loads(r[0]) for r in db.execute(
            "SELECT body FROM records WHERE kind=? AND slot=0 ORDER BY id", (kind,)
        )] == rows
    for entry in manifest["files"]:
        assert [hashlib.sha256(f.read(min(entry["size"]-i, 1048576))).hexdigest()
                for i in range(0, entry["size"], 1048576)] == entry["hashes"]
    assert not f.read()
print("Verified saved annotations, SQLite and exported backup.")
PY
