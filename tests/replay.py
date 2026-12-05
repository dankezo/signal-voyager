"""Replay renderer calls in Mesa GLES. QA only; the wallpaper needs no Python."""
from ctypes import *
from pathlib import Path
import json,os,sys,time
os.environ.setdefault("EGL_PLATFORM","surfaceless")
os.environ.setdefault("LIBGL_ALWAYS_SOFTWARE","true")
os.environ.setdefault("MESA_SHADER_CACHE_DIR","/tmp/signal-mesa-cache")
from PIL import Image

data=json.loads(Path(sys.argv[1]).read_text())
W,H=data["meta"]["canvasResolution"]
egl=CDLL("libEGL.so.1"); gl=CDLL("libGLESv2.so.2")
I=c_int; U=c_uint; P=c_void_p; F=c_float; S=c_char_p; B=c_ubyte; L=c_ssize_t
def api(lib,name,result,*args):
    f=getattr(lib,name);f.restype=result;f.argtypes=args;return f
def get(name,result=None,*args):return api(gl,'gl'+name,result,*args)
display=api(egl,"eglGetDisplay",P,P)(None)
assert api(egl,"eglInitialize",U,P,POINTER(I),POINTER(I))(display,None,None)
assert api(egl,"eglBindAPI",U,U)(0x30A0)
attrs=(I*17)(0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,0x3033,1,0x3040,0x40,0x3038,0,0)
cfg=P(); cnt=I()
assert api(egl,"eglChooseConfig",U,P,POINTER(I),POINTER(P),I,POINTER(I))(display,attrs,byref(cfg),1,byref(cnt)) and cnt.value==1
surf=api(egl,"eglCreatePbufferSurface",P,P,P,POINTER(I))(display,cfg,(I*5)(0x3057,W,0x3056,H,0x3038))
ctx=api(egl,"eglCreateContext",P,P,P,P,POINTER(I))(display,cfg,None,(I*3)(0x3098,3,0x3038))
assert surf and ctx and api(egl,"eglMakeCurrent",U,P,P,P,P)(display,surf,surf,ctx)
create={"Shader":get("CreateShader",U,U),"Program":get("CreateProgram",U)}
gen={item:get("Gen"+item+"s",None,I,POINTER(U)) for item in ("VertexArray","Buffer","Framebuffer","Texture")}
defs={
 "compileShader":("CompileShader",U),"attachShader":("AttachShader",U,U),"linkProgram":("LinkProgram",U),
 "deleteShader":("DeleteShader",U),"bindVertexArray":("BindVertexArray",U),"bindBuffer":("BindBuffer",U,U),
 "enableVertexAttribArray":("EnableVertexAttribArray",U),"vertexAttribPointer":("VertexAttribPointer",U,I,U,B,I,P),
 "bindTexture":("BindTexture",U,U),"texParameteri":("TexParameteri",U,U,I),"bindFramebuffer":("BindFramebuffer",U,U),
 "framebufferTexture2D":("FramebufferTexture2D",U,U,U,U,I),"texImage2D":("TexImage2D",U,I,I,I,I,I,U,U,P),
 "viewport":("Viewport",I,I,I,I),"disable":("Disable",U),"enable":("Enable",U),"useProgram":("UseProgram",U),
 "uniform2f":("Uniform2f",I,F,F),"uniform1f":("Uniform1f",I,F),"uniform1i":("Uniform1i",I,I),
 "drawArrays":("DrawArrays",U,I,I),"activeTexture":("ActiveTexture",U),"clear":("Clear",U),"depthMask":("DepthMask",B),"blendFunc":("BlendFunc",U,U)
}
direct={k:get(v[0],None,*v[1:]) for k,v in defs.items()}
objects={}
def call(name,args):
    def val(x):
        if isinstance(x,dict):return objects[x["id"]]
        if x is None:return 0
        return x
    if name.startswith("create"):
        key=name[6:]; objid=args[-1]["id"]
        if key in create:objects[objid]=create[key](*args[:-1])
        else:
            out=U();gen[key](1,byref(out));objects[objid]=out.value
        return
    if name=="getUniformLocation":
        objects[args[-1]["id"]]=get("GetUniformLocation",I,U,S)(val(args[0]),args[1].encode())
        return
    if name=="shaderSource":
        get("ShaderSource",None,U,I,POINTER(S),POINTER(I))(val(args[0]),1,(S*1)(args[1].encode()),None)
        return
    a=[val(x) for x in args]
    if name=="bufferData":
        array=(F*len(a[1]))(*a[1])
        get("BufferData",None,U,L,P,U)(a[0],sizeof(array),array,a[2])
    elif name=="uniform3fv":
        get("Uniform3fv",None,I,I,POINTER(F))(a[0],1,(F*3)(*a[1]))
    elif name=="uniformMatrix4fv":
        get("UniformMatrix4fv",None,I,I,B,POINTER(F))(a[0],1,a[1],(F*16)(*a[2]))
    else:
        direct[name](*a)
    if name in ('compileShader','linkProgram'):
        shader=name=='compileShader'
        status=I(); get("GetShaderiv" if shader else "GetProgramiv",None,U,U,POINTER(I))(a[0],0x8B81 if shader else 0x8B82,byref(status))
        if not status.value:
            msg=create_string_buffer(8192)
            get("GetShaderInfoLog" if shader else "GetProgramInfoLog",None,U,I,POINTER(I),P)(a[0],8192,None,msg)
            raise RuntimeError(msg.value.decode())
start=time.monotonic()
error=get("GetError",U)
notes=[]
pixels=(B*(W*H*4))()
def draw(calls):
    for i,(k,a) in enumerate(calls):
        call(k,a)
        code=error()
        if code: notes.append((i,k,hex(code)))
    assert not notes,notes
def picture():
    get("ReadPixels",None,I,I,I,I,U,U,P)(0,0,W,H,6408,5121,pixels)
    return Image.frombytes("RGBA",(W,H),bytes(pixels)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert("RGB")
draw(data["init"])
if data.get("movie"):
    import subprocess
    with subprocess.Popen(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pixel_format","rgb24","-video_size",f"{W}x{H}",
        "-framerate",str(data.get("movieFPS",24)),"-i","pipe:0","-c:v","libx264","-preset","fast","-crf","21","-pix_fmt","yuv420p","-movflags","+faststart",sys.argv[2]],stdin=subprocess.PIPE) as enc:
        for frame in data["frames"]:
            draw(frame)
            enc.stdin.write(picture().tobytes())
        enc.stdin.close()
        if enc.wait()!=0: raise RuntimeError("ffmpeg failed")
    print(json.dumps({"frames":len(data["frames"]),"fps":data.get("movieFPS",24),"size":[W,H],"errors":notes,"mode":"cinematic fixture","seconds":round(time.monotonic()-start,3)}))
else:
    draw(data["frames"])
    img=picture();img.save(sys.argv[2],quality=94)
    print(json.dumps({"gl":get("GetString",S,U)(0x1f01).decode(), "size":[W,H],"colors":len(img.getcolors(W*H) or []),
      "seconds":round(time.monotonic()-start,3), "mode":data["meta"]["mode"],"triangles":data["meta"]["triangles"],"errors":notes}))
