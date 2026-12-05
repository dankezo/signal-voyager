"""Build a small flat ZIP for the freestanding wallpaper."""
from pathlib import Path
import sys,zipfile
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1]) if len(sys.argv)>1 else root/"Signal-Voyager-v0.1.2.zip"
files="index.html cockpit.css cockpit.js audio.js flight.js ship.js dimensions.js anomaly.js matrix.js universe.js renderer.js BAT-DAU.txt README.md".split()
with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name in files:
        info=zipfile.ZipInfo(name,date_time=(2026,12,5,0,0,0))
        info.create_system=3
        info.external_attr=0o100644 << 16
        # Normalize CRLF to produce identical archives on Git and Windows checkouts.
        body=(root/name).read_bytes().replace(b"\r\n",b"\n")
        z.writestr(info,body,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(dest) as z:
    assert z.testzip() is None and z.namelist()==files
print(dest,dest.stat().st_size)

