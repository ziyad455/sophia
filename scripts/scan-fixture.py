"""Create a disposable 1,000-page image-only PDF using Poppler and the repo fixture."""
import pathlib
import subprocess
import sys

image = subprocess.check_output([
    "pdftoppm", "-singlefile", "-gray", "-scale-to-x", "602", "-scale-to-y", "800",
    "frontend/tests/fixtures/scanned.pdf",
]).split(b"\n", 3)[3]
assert len(image) == 602 * 800
offsets = []
with pathlib.Path(sys.argv[1]).open("xb") as out:
    def obj(body):
        offsets.append(out.tell())
        out.write(f"{len(offsets)} 0 obj\n".encode() + body + b"\nendobj\n")

    out.write(b"%PDF-1.7\n")
    obj(b"<< /Type /Catalog /Pages 2 0 R >>")
    kids = " ".join(f"{4+i*2} 0 R" for i in range(1000))
    obj(f"<< /Type /Pages /Count 1000 /Kids [{kids}] >>".encode())
    commands = b"q 602 0 0 800 0 0 cm /Im Do Q"
    obj(f"<< /Length {len(commands)} >>\nstream\n".encode() + commands + b"\nendstream")
    for i in range(1000):
        obj(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 602 800] /Resources << /XObject << /Im {5+i*2} 0 R >> >> /Contents 3 0 R >>".encode())
        obj(b"<< /Type /XObject /Subtype /Image /Width 602 /Height 800 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 481600 >>\nstream\n" + image + b"\nendstream")
    start = out.tell()
    out.write(f"xref\n0 {len(offsets)+1}\n0000000000 65535 f \n".encode())
    for offset in offsets:
        out.write(f"{offset:010} 00000 n \n".encode())
    out.write(f"trailer\n<< /Size {len(offsets)+1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode())
