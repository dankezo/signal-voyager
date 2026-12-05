"""Compose a short original score for the capture harness; no input audio."""
from array import array
from math import sin, cos, pi, exp
from wave import open as wav
import sys
rate=32000
audio=array('h')
for i in range(10*rate):
    t=i/rate
    q=t%0.5
    z=t%0.25
    bass=(41.203,48.999,36.708,55.)[int(t//2.5)]
    tick=int(t*4)
    kick=.33*sin(2*pi*(47*q+3.5*(1-exp(-q*30))))*exp(-q*15)*min(1,q*380)
    drone=.13*sin(2*pi*bass*t)*(.58+.42*(1-exp(-q*13)))
    chord=bass*(2,2.9966,4,5.3394)[(tick//2)%4]
    ping=.105*sin(2*pi*chord*z)*sin(min(pi,z*64))*exp(-8*z)
    pad=.063*sin(2*pi*(bass*3)*t+.2*sin(t*.8))
    # Gentle fade makes the 10-second film self-contained.
    env=min(t*13,1.,max(0.,(10.-t)*3.7))
    audio.append(int(32766*env*(kick+drone+pad+ping)))
with wav(sys.argv[1],"wb") as f:
    f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(audio.tobytes())
