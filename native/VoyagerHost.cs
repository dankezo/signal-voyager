using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("Signal Voyager")]
[assembly: System.Reflection.AssemblyDescription("Audio-reactive procedural space wallpaper")]
[assembly: System.Reflection.AssemblyProduct("Signal Voyager")]
[assembly: System.Reflection.AssemblyVersion("0.1.0.0")]
[assembly: System.Reflection.AssemblyFileVersion("0.1.0.0")]

namespace SignalVoyager.Native
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            string smokeReport = null;
            if (args.Length == 2 && args[0] == "--smoke-report")
                smokeReport = Path.GetFullPath(args[1]);
            else if (args.Length != 0)
            {
                MessageBox.Show("Usage: Signal-Voyager.exe [--smoke-report <report.json>]", "Signal Voyager", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return 2;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var window = new VoyagerWindow(smokeReport))
                Application.Run(window);
            return Environment.ExitCode;
        }
    }

    internal sealed class VoyagerWindow : Form
    {
        private const string Host = "signal-voyager.local";
        private const string Home = "https://signal-voyager.local/index.html";
        private readonly string smokeReport;
        private readonly WebView2 web;
        private readonly Label loading;
        private readonly Timer watchdog;
        private bool smokeStarted, fullscreen;
        private FormBorderStyle previousBorder;
        private FormWindowState previousState;
        private Rectangle previousBounds;

        internal VoyagerWindow(string report)
        {
            smokeReport = report;
            Text = "Signal Voyager";
            BackColor = Color.FromArgb(7, 13, 17);
            ClientSize = new Size(1280, 800);
            MinimumSize = new Size(560, 360);
            StartPosition = FormStartPosition.CenterScreen;
            KeyPreview = true;
            if (report != null)
            {
                ShowInTaskbar = false;
                StartPosition = FormStartPosition.Manual;
                Location = new Point(-1800, 30);
            }
            loading = new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, ForeColor = Color.Aquamarine, Text = "Signal Voyager  /  Loading flight systems" };
            web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
            Controls.Add(web);
            Controls.Add(loading);
            loading.BringToFront();
            watchdog = new Timer { Interval = 30000 };
            watchdog.Tick += delegate { watchdog.Stop(); Fail("Timed out starting the flight renderer."); };
            Shown += InitializeAsync;
            KeyDown += delegate(object sender, KeyEventArgs e)
            {
                if (e.KeyCode == Keys.F11 || (e.KeyCode == Keys.Escape && fullscreen)) { ToggleFullscreen(); e.Handled = true; }
            };
        }

        private static bool IsAppUri(string value)
        {
            Uri uri;
            return Uri.TryCreate(value, UriKind.Absolute, out uri) &&
                uri.Scheme == Uri.UriSchemeHttps && uri.Host == Host &&
                uri.IsDefaultPort && uri.UserInfo.Length == 0;
        }

        private static bool IsUserWebUri(string value)
        {
            Uri uri;
            return Uri.TryCreate(value, UriKind.Absolute, out uri) &&
                (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp) &&
                uri.Host.Length > 0 && uri.UserInfo.Length == 0 && uri.Host != Host;
        }

        private async void InitializeAsync(object sender, EventArgs e)
        {
            if (smokeReport != null) watchdog.Start();
            try
            {
                var assets = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets");
                if (!File.Exists(Path.Combine(assets, "index.html")))
                    throw new IOException("Extract the entire ZIP first. Keep the assets folder next to Signal-Voyager.exe.");

                string loaderVersion;
                try { loaderVersion = CoreWebView2Environment.GetAvailableBrowserVersionString(); }
                catch (WebView2RuntimeNotFoundException)
                {
                    throw new InvalidOperationException("Microsoft Edge WebView2 Runtime is missing. Install the Evergreen Runtime from https://developer.microsoft.com/microsoft-edge/webview2/ and reopen Signal Voyager.");
                }
                if (String.IsNullOrWhiteSpace(loaderVersion))
                    throw new InvalidOperationException("Microsoft Edge WebView2 Runtime is missing. See the included README-WINDOWS.txt.");

                string data = smokeReport == null
                    ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SignalVoyager", "WebView2")
                    : Path.Combine(Path.GetDirectoryName(smokeReport), "SignalVoyager-smoke-profile");
                var environment = await CoreWebView2Environment.CreateAsync(null, data, null);
                await web.EnsureCoreWebView2Async(environment);
                var core = web.CoreWebView2;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsWebMessageEnabled = true;
                core.SetVirtualHostNameToFolderMapping(Host, assets, CoreWebView2HostResourceAccessKind.Deny);
                core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs nav)
                { if (!IsAppUri(nav.Uri)) nav.Cancel = true; };
                core.FrameNavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs nav)
                { if (!IsAppUri(nav.Uri)) nav.Cancel = true; };
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += delegate(object s, CoreWebView2WebResourceRequestedEventArgs req)
                {
                    Uri uri;
                    bool localObject = Uri.TryCreate(req.Request.Uri, UriKind.Absolute, out uri) &&
                        (uri.Scheme == "data" || (uri.Scheme == "blob" && IsAppUri(req.Request.Uri.Substring(5))));
                    if (!IsAppUri(req.Request.Uri) && !localObject)
                        req.Response = environment.CreateWebResourceResponse(null, 403, "Local view only", "");
                };
                core.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs request)
                {
                    request.State = CoreWebView2PermissionState.Deny;
                };
                core.DownloadStarting += delegate(object s, CoreWebView2DownloadStartingEventArgs download)
                { download.Cancel = true; };
                core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs window)
                {
                    window.Handled = true;
                    if (window.IsUserInitiated && IsUserWebUri(window.Uri))
                    {
                        try { Process.Start(new ProcessStartInfo(window.Uri) { UseShellExecute = true }); }
                        catch (System.ComponentModel.Win32Exception) { }
                    }
                };
                core.WebMessageReceived += delegate(object s, CoreWebView2WebMessageReceivedEventArgs message)
                {
                    if (!IsAppUri(message.Source)) return;
                    try
                    {
                        var command = message.TryGetWebMessageAsString();
                        if (command == "signal-voyager:fullscreen" || (command == "signal-voyager:exit-fullscreen" && fullscreen)) ToggleFullscreen();
                    }
                    catch (ArgumentException) { }
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "addEventListener('keydown', e => { if(e.key==='F11'){ e.preventDefault(); chrome.webview.postMessage('signal-voyager:fullscreen'); } else if(e.key==='Escape'){ chrome.webview.postMessage('signal-voyager:exit-fullscreen'); } });");
                core.NavigationCompleted += async delegate(object s, CoreWebView2NavigationCompletedEventArgs completed)
                {
                    if (!completed.IsSuccess) { Fail("The bundled flight page could not load: " + completed.WebErrorStatus); return; }
                    loading.Visible = false;
                    if (smokeReport != null && !smokeStarted)
                    {
                        smokeStarted = true;
                        await RunSmokeAsync(loaderVersion);
                    }
                };
                core.Navigate(Home);
            }
            catch (Exception ex) { Fail(ex.Message); }
        }

        private async Task RunSmokeAsync(string runtimeVersion)
        {
            try
            {
                string value = null;
                for (int attempt = 0; attempt < 24; attempt++)
                {
                    value = await web.CoreWebView2.ExecuteScriptAsync(
                        "(() => { const v=window.Voyager;const c=document.getElementById('flight-canvas');return {title:document.title,webgl2:!!(c&&c.getContext('webgl2')),ready:!!(v&&v.rendered),triangles:v&&v.triangles||0,scene:v&&v.sector,canvas:[c&&c.width,c&&c.height]};})()");
                    if (value.Contains("\"ready\":true")) break;
                    await Task.Delay(400);
                }
                bool passed = !String.IsNullOrEmpty(value) && value.Contains("\"ready\":true") && value.Contains("\"webgl2\":true");
                string performance = "null";
                if (passed)
                {
                    await web.CoreWebView2.ExecuteScriptAsync(
                        "(() => {const a=[];let first=-1,last=-1;window.__voyagerNativeQA=null;const tick=t=>{if(first<0) first=t;if(last>=0)a.push(t-last);last=t;if(t-first<4000)requestAnimationFrame(tick);else{const s=[...a].sort((x,y)=>x-y),q=p=>s[Math.max(0,Math.ceil(p*s.length)-1)];window.__voyagerNativeQA={frames:a.length,medianFps:1000/q(.5),medianMs:q(.5),p95Ms:q(.95),worstMs:q(1),viewport:[innerWidth,innerHeight],visibility:document.visibilityState,focused:document.hasFocus(),mode:'default rear view, automated offscreen'};}};requestAnimationFrame(tick);})()");
                    for (int attempt = 0; attempt < 15; attempt++)
                    {
                        await Task.Delay(500);
                        performance = await web.CoreWebView2.ExecuteScriptAsync("window.__voyagerNativeQA");
                        if (!String.IsNullOrEmpty(performance) && performance != "null") break;
                    }
                }
                File.WriteAllText(smokeReport,
                    "{\"result\":\"" + (passed ? "pass" : "fail") + "\",\"runtime\":" +
                    Quote(runtimeVersion) + ",\"page\":" + (value ?? "null") + ",\"frameTiming\":" + (performance ?? "null") + "}");
                if (passed)
                {
                    using (var image = File.Open(smokeReport + ".png", FileMode.Create, FileAccess.Write))
                        await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, image);
                }
                Environment.ExitCode = passed ? 0 : 2;
                watchdog.Stop();
                Close();
            }
            catch (Exception ex) { Fail(ex.Message); }
        }

        private static string Quote(string value)
        {
            return "\"" + (value ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"")
                .Replace("\r", "\\r").Replace("\n", "\\n").Replace("\t", "\\t") + "\"";
        }

        private void ToggleFullscreen()
        {
            if (!fullscreen)
            {
                previousBorder = FormBorderStyle;
                previousState = WindowState;
                previousBounds = RestoreBounds;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = Screen.FromControl(this).Bounds;
            }
            else
            {
                FormBorderStyle = previousBorder;
                Bounds = previousBounds;
                WindowState = previousState;
            }
            fullscreen = !fullscreen;
        }

        private void Fail(string message)
        {
            watchdog.Stop();
            Environment.ExitCode = 2;
            if (smokeReport != null)
            {
                try { File.WriteAllText(smokeReport, "{\"result\":\"fail\",\"reason\":" + Quote(message) + "}"); }
                catch (IOException) { }
            }
            else MessageBox.Show(this, message, "Signal Voyager could not start", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            Close();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) watchdog.Dispose();
            base.Dispose(disposing);
        }
    }
}
