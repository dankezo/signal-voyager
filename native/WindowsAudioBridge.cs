using System;
using System.Windows.Forms;

namespace SignalVoyager.Native
{
    internal sealed partial class VoyagerWindow
    {
        private SystemAudioMonitor outputMonitor;
        private Timer outputTimer;
        private string sentAudioSignal;
        private int audioHeartbeat;
        private void SendOutputSignal(string signal)
        {
            if(web.CoreWebView2 == null || web.CoreWebView2.IsSuspended || !IsAppUri(web.Source == null ? "" : web.Source.AbsoluteUri)) return;
            try { web.CoreWebView2.PostWebMessageAsJson(signal); }
            catch (InvalidOperationException) {}
        }
        private void SetSystemOutput(bool enabled)
        {
            if(!enabled)
            {
                if(outputTimer != null){outputTimer.Stop();outputTimer.Dispose();outputTimer=null;}
                if(outputMonitor != null){outputMonitor.Dispose();outputMonitor=null;}
                sentAudioSignal=null;
                SendOutputSignal("{\"type\":\"voyager-system\",\"status\":\"off\"}");
                return;
            }
            if(outputMonitor != null) return;
            outputMonitor=new SystemAudioMonitor();
            outputTimer=new Timer { Interval=30 };
            outputTimer.Tick+=delegate
            {
                if(outputMonitor==null)return;
                var value=outputMonitor.Latest;
                if(value==sentAudioSignal && ++audioHeartbeat<6)return;
                audioHeartbeat=0;
                sentAudioSignal=value;
                SendOutputSignal(value);
            };
            outputTimer.Start();
            SendOutputSignal(outputMonitor.Latest);
        }
    }
}
