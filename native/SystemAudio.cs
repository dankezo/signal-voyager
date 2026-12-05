using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Diagnostics;

namespace SignalVoyager.Native
{
    // Shared-mode WASAPI render loopback. PCM stays in this worker's short
    // in-memory ring; only RMS and quantized band envelopes go to WebView.
    internal sealed class SystemAudioMonitor : IDisposable
    {
        private readonly Thread worker;
        private readonly ManualResetEvent stop = new ManualResetEvent(false);
        internal volatile string Latest = "{\"type\":\"voyager-system\",\"status\":\"starting\"}";
        internal SystemAudioMonitor()
        {
            worker = new Thread(Run) { Name = "Voyager output analysis", IsBackground = true };
            worker.SetApartmentState(ApartmentState.MTA);
            worker.Start();
        }
        public void Dispose(){ stop.Set(); if(worker.Join(800)) stop.Dispose(); }
        private static void Check(int hr){ Marshal.ThrowExceptionForHR(hr); }
        private static void Free(object obj){ if(obj != null && Marshal.IsComObject(obj)) Marshal.ReleaseComObject(obj); }
        private void Run()
        {
            while (!stop.WaitOne(0))
            {
                try { ReadEndpoint(); }
                catch (COMException) { Latest = "{\"type\":\"voyager-system\",\"status\":\"unavailable\"}"; }
                catch (NotSupportedException) { Latest = "{\"type\":\"voyager-system\",\"status\":\"unsupported\"}"; }
                if (stop.WaitOne(900)) return;
            }
        }
        private void ReadEndpoint()
        {
            var enumerator = (IEndpointEnumerator)new EndpointEnumerator();
            IEndpoint endpoint = null; object clientObj = null, captureObj = null;
            IAudioClient client = null; IntPtr fmt = IntPtr.Zero; bool started = false;
            try
            {
                Check(enumerator.DefaultEndpoint(0, 1, out endpoint)); // eRender, eMultimedia
                string id; Check(endpoint.GetId(out id));
                Guid iid = typeof(IAudioClient).GUID;
                Check(endpoint.Activate(ref iid, 23, IntPtr.Zero, out clientObj));
                client = (IAudioClient)clientObj;
                Check(client.GetMixFormat(out fmt));
                int tag = (ushort)Marshal.ReadInt16(fmt, 0), channels = (ushort)Marshal.ReadInt16(fmt, 2);
                int rate = Marshal.ReadInt32(fmt, 4), frameBytes = (ushort)Marshal.ReadInt16(fmt, 12);
                int bits = (ushort)Marshal.ReadInt16(fmt, 14), stride = bits / 8, sub = tag;
                if (tag == 65534 && (ushort)Marshal.ReadInt16(fmt, 16) >= 22) sub = Marshal.ReadInt32(fmt, 24);
                if (channels < 1 || channels > 32 || rate < 12000 || rate > 384000 || frameBytes != channels * stride ||
                    !((sub == 3 && bits == 32) || (sub == 1 && (bits == 16 || bits == 24 || bits == 32))))
                    throw new NotSupportedException();
                Check(client.Initialize(0, 0x20000 | 0x80000, 1000000, 0, fmt, IntPtr.Zero)); // loopback, no persistent session
                iid = typeof(IAudioCapture).GUID; Check(client.GetService(ref iid,out captureObj));
                var reader = (IAudioCapture)captureObj;
                Check(client.Start()); started = true;
                var meter = new BandMeter(rate);
                var time = Stopwatch.StartNew();
                long publish = 0, seen = -1000, refresh = 2000;
                byte[] data = new byte[0];
                Latest = meter.Json(false);
                while(!stop.WaitOne(9))
                {
                    uint count; Check(reader.GetNextPacketSize(out count));
                    for(int packet = 0; count != 0 && packet < 24; packet++)
                    {
                        IntPtr ptr; uint frames, flags; ulong deviceTime, clockTime;
                        Check(reader.GetBuffer(out ptr,out frames,out flags,out deviceTime,out clockTime));
                        try {
                            if (frames > rate || (frames > 0 && ptr == IntPtr.Zero && (flags & 2) == 0)) throw new NotSupportedException();
                            if ((flags & 2) == 0 && frames > 0) {
                                int bytes = checked((int)frames * frameBytes);
                                if(data.Length < bytes) data = new byte[bytes];
                                Marshal.Copy(ptr,data,0,bytes);
                            }
                            for (int i=0; i<frames; i++) {
                                if ((flags & 2) != 0) { meter.Append(0); continue; }
                                int off=i*frameBytes;
                                double l=Decode(data,off,sub,stride), r=channels>1?Decode(data,off+stride,sub,stride):l;
                                meter.Append((l+r)*.5);
                            }
                            if(frames>0) seen=time.ElapsedMilliseconds;
                        } finally { Check(reader.ReleaseBuffer(frames)); }
                        Check(reader.GetNextPacketSize(out count));
                    }
                    long now=time.ElapsedMilliseconds;
                    if(now>=publish) {
                        if(now-seen>150) meter.Clear();
                        Latest=meter.Json(now-seen<=150);
                        publish=now+25;
                    }
                    if(now>=refresh) {
                        IEndpoint current=null;
                        try {
                            Check(enumerator.DefaultEndpoint(0,1,out current)); string currentId;
                            Check(current.GetId(out currentId));
                            if(!String.Equals(id,currentId,StringComparison.Ordinal)) return;
                        } finally { Free(current); }
                        refresh=now+2000;
                    }
                }
            }
            finally {
                if(started) client.Stop();
                if(fmt != IntPtr.Zero) Marshal.FreeCoTaskMem(fmt);
                Free(captureObj); Free(clientObj); Free(endpoint); Free(enumerator);
            }
        }
        private static double Decode(byte[] bytes, int at, int kind, int stride)
        {
            double x;
            if(kind==3) x = BitConverter.ToSingle(bytes,at);
            else if(stride==2) x = BitConverter.ToInt16(bytes,at)/32768.0;
            else if(stride==3) x = ((bytes[at] << 8) | (bytes[at+1] << 16) | (bytes[at+2] << 24))/2147483648.0;
            else x=BitConverter.ToInt32(bytes,at)/2147483648.0;
            return Double.IsNaN(x) || Double.IsInfinity(x) ? 0 : Math.Max(-1,Math.Min(1,x));
        }

        [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
        private class EndpointEnumerator {}
        [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IEndpointEnumerator
        {
            [PreserveSig] int EnumEndpoints(int flow,int state,out IntPtr devices);
            [PreserveSig] int DefaultEndpoint(int flow,int role,out IEndpoint endpoint);
        }
        [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IEndpoint
        {
            [PreserveSig] int Activate(ref Guid iid,int context,IntPtr parameters,[MarshalAs(UnmanagedType.IUnknown)] out object result);
            [PreserveSig] int OpenPropertyStore(int flags,out IntPtr propertyStore);
            [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        }
        [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IAudioClient
        {
            [PreserveSig] int Initialize(int mode,uint flags,long duration,long period,IntPtr format,IntPtr session);
            [PreserveSig] int GetBufferSize(out uint size);
            [PreserveSig] int GetStreamLatency(out long latency);
            [PreserveSig] int GetCurrentPadding(out uint padding);
            [PreserveSig] int IsFormatSupported(int mode,IntPtr format,out IntPtr closest);
            [PreserveSig] int GetMixFormat(out IntPtr format);
            [PreserveSig] int GetDevicePeriod(out long regular,out long minimum);
            [PreserveSig] int Start();
            [PreserveSig] int Stop();
            [PreserveSig] int Reset();
            [PreserveSig] int SetEventHandle(IntPtr eventHandle);
            [PreserveSig] int GetService(ref Guid iid,[MarshalAs(UnmanagedType.IUnknown)] out object service);
        }
        [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IAudioCapture
        {
            [PreserveSig] int GetBuffer(out IntPtr ptr,out uint frames,out uint flags,out ulong devPos,out ulong clock);
            [PreserveSig] int ReleaseBuffer(uint frames);
            [PreserveSig] int GetNextPacketSize(out uint frames);
        }
    }

    // Longer-window tonal evidence for the default output. Unlike the fast
    // transient meter, this bank integrates ~170ms to separate adjacent notes.
    internal sealed class TonalMeter
    {
        private const int Count = 2048, First = 43, Notes = 52;
        private readonly double[] ring=new double[Count], window=new double[Count], scratch=new double[Count];
        private readonly double[] coeff=new double[Notes], power=new double[Notes], chroma=new double[12];
        private readonly int decimation;
        private int next, warm, phase;
        private double sum;
        private long refresh;
        private string current="null";
        private readonly Stopwatch time=Stopwatch.StartNew();
        internal TonalMeter(int rate)
        {
            decimation=Math.Max(1,(int)Math.Round(rate/12000.0));
            double sampleRate=(double)rate/decimation;
            for(int i=0;i<Count;i++)window[i]=.5-.5*Math.Cos(2*Math.PI*i/(Count-1));
            for(int i=0;i<Notes;i++)coeff[i]=2*Math.Cos(2*Math.PI*440*Math.Pow(2,(i+First-69)/12.0)/sampleRate);
        }
        internal void Clear(){ next=warm=phase=0;sum=0;current="null";refresh=0; }
        internal void Add(double x)
        {
            sum+=x;
            if(++phase<decimation)return;
            ring[next]=sum/decimation;
            next=(next+1)&(Count-1);
            sum=0;phase=0;if(warm<Count)warm++;
        }
        internal string Evidence()
        {
            var now=time.ElapsedMilliseconds;
            if(warm<Count)return "null";
            if(now<refresh)return current;
            refresh=now+105;
            for(int i=0;i<Count;i++)scratch[i]=ring[(next+i)&(Count-1)]*window[i];
            double strongest=0;
            for(int s=0;s<Notes;s++)
            {
                double a=0,b=0,c=coeff[s];
                for(int i=0;i<Count;i++){double y=scratch[i]+c*a-b;b=a;a=y;}
                power[s]=Math.Max(0,(a*a+b*b-c*a*b)*16/(Count*(double)Count));
                strongest=Math.Max(strongest,power[s]);
            }
            if(strongest<.00000025)return current="null";
            Array.Clear(chroma,0,12);
            int best=0;
            double total=0, max=0;
            for(int s=0;s<Notes;s++)
            {
                double p=power[s];
                if(p<strongest*.016||(s>0&&p<power[s-1])||(s+1<Notes&&p<power[s+1]))continue;
                double weight=Math.Sqrt(p/strongest)*Math.Pow(2,-s/35.0);
                chroma[(s+First)%12]+=weight;total+=weight;
                if(weight>max){best=s;max=weight;}
            }
            if(total<=0)return current="null";
            var j=new StringBuilder(140).Append("{\"pitch\":").Append(best+First).Append(",\"confidence\":");
            N(j,Math.Min(1,Math.Max(0,(10*Math.Log10(strongest)+66)/29)));
            j.Append(",\"chroma\":[");
            for(int i=0;i<12;i++){if(i>0)j.Append(',');N(j,chroma[i]/total);}
            return current=j.Append("]}").ToString();
        }
        private static void N(StringBuilder b,double v){ b.Append(v.ToString("0.0000",CultureInfo.InvariantCulture)); }
    }

    internal sealed class BandMeter
    {
        private const int N=2048;
        private int next;
        private readonly double[] ring=new double[N], window=new double[N], re=new double[N], im=new double[N], mags=new double[N/2];
        private readonly int[] reverse=new int[N], lo=new int[64], hi=new int[64];
        private readonly double[] cos=new double[N/2], sin=new double[N/2];
        private readonly int rate;
        private readonly TonalMeter tone;
        internal BandMeter(int sampleRate)
        {
            rate=sampleRate;tone=new TonalMeter(rate);
            for(int i=0;i<N;i++){
                window[i]=.5-.5*Math.Cos(2*Math.PI*i/(N-1));
                int a=i,b=0;for(int bit=0;bit<11;bit++){b=(b<<1)|(a&1);a>>=1;}reverse[i]=b;
                if(i<N/2){cos[i]=Math.Cos(-2*Math.PI*i/N);sin[i]=Math.Sin(-2*Math.PI*i/N);}
            }
            for(int i=0;i<64;i++){
                lo[i]=Math.Max(1,(int)Math.Floor(26*Math.Pow(260,i/64.0)*N/rate));
                hi[i]=Math.Min(N/2,Math.Max(lo[i]+1,(int)Math.Ceiling(26*Math.Pow(260,(i+1)/64.0)*N/rate)));
            }
        }
        internal void Append(double x){ring[next]=x;next=(next+1)&(N-1);tone.Add(x);}
        internal void Clear(){Array.Clear(ring,0,N);next=0;tone.Clear();}
        internal string Json(bool recent)
        {
            if(!recent) return "{\"type\":\"voyager-system\",\"status\":\"listening\"}";
            double power=0;
            for(int i=0;i<N;i++){
                double x=ring[(next+i)&(N-1)];power+=x*x;
                re[reverse[i]]=x*window[i];im[reverse[i]]=0;
            }
            for(int len=2;len<=N;len*=2) for(int start=0;start<N;start+=len){
                int half=len/2;
                for(int j=0;j<half;j++){
                    int a=start+j,b=a+half,m=j*N/len;
                    double r=cos[m]*re[b]-sin[m]*im[b], i=sin[m]*re[b]+cos[m]*im[b];
                    re[b]=re[a]-r;im[b]=im[a]-i;re[a]+=r;im[a]+=i;
                }
            }
            double low=0, body=0, presence=0, air=0, correction=4.0/N;
            for(int i=1;i<N/2;i++){
                double m=(re[i]*re[i]+im[i]*im[i])*correction*correction;
                mags[i]=m;
                // Butterworth-shaped low-band energy, equivalent RMS scale;
                // distortion from sub-34Hz / bass-independent highs is suppressed.
                double f=(double)i*rate/N, pass=1/(1+Math.Pow(34/f,8))/(1+Math.Pow(f/145,8));
                low+=m*pass/3.0;
                if(f>=45 && f<=165) body+=m;
                if(f>=360 && f<=2150) presence+=m;
                if(f>=2850 && f<=11200) air+=m;
            }
            var json=new StringBuilder(550).Append("{\"type\":\"voyager-system\",\"status\":\"active\",\"rms\":");
            Num(json,Math.Sqrt(power/N));json.Append(",\"kickLevel\":");Num(json,Math.Sqrt(low));json.Append(",\"bands\":[");
            for(int i=0;i<64;i++){
                if(i>0)json.Append(',');
                double peak=0;for(int j=lo[i];j<hi[i];j++)peak=Math.Max(peak,mags[j]);
                double db=10*Math.Log10(Math.Max(1e-12,peak));
                Num(json,Math.Pow(Math.Max(0,Math.Min(1,(db+82)/74)),1.28));
            }
            json.Append("],\"detailBands\":[");
            Num(json,Math.Sqrt(body/3.0));json.Append(',');
            Num(json,Math.Sqrt(presence/3.0));json.Append(',');
            Num(json,Math.Sqrt(air/3.0));
            return json.Append("],\"tone\":").Append(tone.Evidence()).Append('}').ToString();
        }
        private static void Num(StringBuilder dst,double x)
        { dst.Append(Math.Min(1,x).ToString("0.0000",CultureInfo.InvariantCulture)); }
    }
}
