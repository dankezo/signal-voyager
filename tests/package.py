"""Build a small flat ZIP for the freestanding wallpaper."""
from pathlib import Path
import sys,zipfile
root=Path(__file__).resolve().parents[1]
dest=Path(sys.argv[1]) if len(sys.argv)>1 else root/"Signal-Voyager-v0.1.0.zip"
files="index.html cockpit.css cockpit.js audio.js flight.js ship.js universe.js renderer.js BAT-DAU.txt README.md".split()
with zipfile.ZipFile(dest,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name in files:z.write(root/name,name)
with zipfile.ZipFile(dest) as z:
    assert z.testzip() is None and z.namelist()==files
print(dest,dest.stat().st_size)

