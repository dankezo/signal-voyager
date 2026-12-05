using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("Signal Voyager")]
[assembly: System.Reflection.AssemblyDescription("Audio-reactive procedural space wallpaper")]
[assembly: System.Reflection.AssemblyProduct("Signal Voyager")]
[assembly: System.Reflection.AssemblyVersion("0.1.5.0")]
[assembly: System.Reflection.AssemblyFileVersion("0.1.5.0")]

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

    internal sealed partial class VoyagerWindow : Form
    {
        private const string Host = "signal-voyager.local";
        private const string Home = "https://signal-voyager.local/index.html";
        private readonly string smokeReport;
        private readonly WebView2 web;
        private readonly Label loading;
        private readonly Timer watchdog;
        private readonly NotifyIcon tray;
        private readonly ContextMenuStrip trayMenu;
        private readonly ToolStripMenuItem setWallpaperItem, restoreWallpaperItem, liveWallpaperItem, stopLiveWallpaperItem;
        private readonly Timer liveWatch;
        private LiveDesktopSurface liveSurface;
        private DesktopAttachment liveAttachment;
        private bool liveBusy, livePreviousScenic;
        private readonly Icon trayIcon;
        private bool smokeStarted, fullscreen, exitRequested, pageReady, hidOnce, wallpaperBusy;
        private int visibilityGeneration;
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
            liveWatch = new Timer { Interval = 1250 };
            liveWatch.Tick += delegate { CheckLiveWallpaper(); };
            watchdog = new Timer { Interval = 30000 };
            watchdog.Tick += delegate { watchdog.Stop(); Fail("Timed out starting the flight renderer."); };
            if (smokeReport == null)
            {
                trayIcon = MakeTrayIcon();
                Icon = trayIcon;
                trayMenu = new ContextMenuStrip();
                trayMenu.Items.Add("Open Signal Voyager", null, delegate { RestoreWindow(); });
                trayMenu.Items.Add("Hide to tray", null, delegate { HideToTray(); });
                trayMenu.Items.Add(new ToolStripSeparator());
                liveWallpaperItem = (ToolStripMenuItem)trayMenu.Items.Add("Start live wallpaper...", null, async delegate { await StartLiveWallpaperAsync(true); });
                stopLiveWallpaperItem = (ToolStripMenuItem)trayMenu.Items.Add("Stop live wallpaper / Open preview", null, delegate { RestoreWindow(); });
                trayMenu.Items.Add(new ToolStripSeparator());
                setWallpaperItem = (ToolStripMenuItem)trayMenu.Items.Add("Set static desktop frame...", null, async delegate { await SetStaticWallpaperAsync(); });
                restoreWallpaperItem = (ToolStripMenuItem)trayMenu.Items.Add("Restore previous wallpaper", null, delegate { RestoreWallpaper(); });
                trayMenu.Items.Add(new ToolStripSeparator());
                trayMenu.Items.Add("Exit Signal Voyager", null, delegate { exitRequested = true; Close(); });
                trayMenu.Opening += delegate
                {
                    liveWallpaperItem.Enabled = pageReady && !wallpaperBusy && !liveBusy && liveAttachment == null;
                    stopLiveWallpaperItem.Enabled = liveAttachment != null;
                    setWallpaperItem.Enabled = pageReady && !wallpaperBusy && liveAttachment == null;
                    restoreWallpaperItem.Enabled = !wallpaperBusy && liveAttachment == null && File.Exists(WallpaperStatePath);
                };
                tray = new NotifyIcon { Text = "Signal Voyager", Icon = trayIcon, ContextMenuStrip = trayMenu, Visible = true };
                tray.MouseDoubleClick += delegate(object sender, MouseEventArgs e) { if (e.Button == MouseButtons.Left) RestoreWindow(); };
                FormClosing += delegate(object sender, FormClosingEventArgs e)
                {
                    if (!exitRequested && e.CloseReason == CloseReason.UserClosing)
                    {
                        e.Cancel = true;
                        HideToTray();
                    }
                    else StopLiveWallpaper();
                };
            }
            Shown += InitializeAsync;
            KeyDown += delegate(object sender, KeyEventArgs e)
            {
                if (e.KeyCode == Keys.F11 || (e.KeyCode == Keys.Escape && fullscreen)) { ToggleFullscreen(); e.Handled = true; }
            };
        }


        private static Icon MakeTrayIcon()
        {
            using (var image = new Bitmap(32, 32))
            using (var g = Graphics.FromImage(image))
            using (var halo = new Pen(Color.FromArgb(85, 222, 202), 2))
            using (var hull = new SolidBrush(Color.FromArgb(224, 252, 244)))
            using (var thrust = new SolidBrush(Color.FromArgb(105, 225, 244)))
            {
                g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                g.DrawEllipse(halo, 2, 2, 27, 27);
                g.FillPolygon(hull, new[] { new Point(16, 5), new Point(24, 22), new Point(16, 18), new Point(8, 22) });
                g.FillPolygon(thrust, new[] { new Point(16, 20), new Point(18, 24), new Point(16, 28), new Point(14, 24) });
                var handle = image.GetHicon();
                try { return (Icon)Icon.FromHandle(handle).Clone(); }
                finally { DestroyIcon(handle); }
            }
        }

        [DllImport("user32.dll")]
        private static extern bool DestroyIcon(IntPtr handle);

        private void HideToTray()
        {
            if (tray == null || !Visible) return;
            if (fullscreen) ToggleFullscreen();
            var generation = ++visibilityGeneration;
            web.Visible = false;
            Hide();
            if (!hidOnce)
            {
                hidOnce = true;
                tray.ShowBalloonTip(2200, "Signal Voyager", "It is still in the notification area. Double-click to reopen, or right-click to exit.", ToolTipIcon.Info);
            }
            SuspendWhileHidden(generation);
        }

        private async void SuspendWhileHidden(int generation)
        {
            if (!pageReady || web.CoreWebView2 == null || Visible || IsDisposed || liveAttachment != null) return;
            if (outputMonitor != null) SetSystemOutput(false);
            try
            {
                var core = web.CoreWebView2;
                await core.TrySuspendAsync();
                if (!IsDisposed && (Visible || liveAttachment != null || generation != visibilityGeneration)) core.Resume();
            }
            catch (InvalidOperationException) { }
            catch (COMException) { }
        }

        private void RestoreWindow()
        {
            if (IsDisposed || exitRequested) return;
            StopLiveWallpaper();
            ++visibilityGeneration;
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            web.Visible = true;
            Show();
            if (web.CoreWebView2 != null && web.CoreWebView2.IsSuspended) web.CoreWebView2.Resume();
            Activate();
        }

        private async Task<bool> StartLiveWallpaperAsync(bool confirm)
        {
            if (tray == null || !pageReady || wallpaperBusy || liveBusy || liveAttachment != null ||
                IsDisposed || web.CoreWebView2 == null) return false;
            liveBusy = true;
            LiveDesktopSurface surface = null;
            DesktopAttachment placement = null;
            try
            {
                if (confirm)
                {
                    RestoreWindow();
                    var choice = MessageBox.Show(this,
                        "Play the flight behind the desktop icons on this monitor until Signal Voyager exits? " +
                        "This preview feature uses the Windows Explorer desktop layer and never changes your saved wallpaper. " +
                        "Use Stop live wallpaper or Open from the tray to return to the preview.",
                        "Start live wallpaper", MessageBoxButtons.OKCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                    if (choice != DialogResult.OK) return false;
                }
                if (fullscreen) ToggleFullscreen();
                var core = web.CoreWebView2;
                if (core.IsSuspended) core.Resume();
                surface = new LiveDesktopSurface(BackColor);
                string error;
                if (!DesktopAttachment.TryAttach(surface, web.Handle, out placement, out error))
                {
                    if (confirm) WallpaperNotice(error, MessageBoxIcon.Information);
                    return false;
                }

                var previous = await core.ExecuteScriptAsync(
                    "(()=>{const u=window.VoyagerUI;if(!u||typeof u.getScenic!=='function'||typeof u.setScenic!=='function'||!window.Voyager?.rendered)return null;" +
                    "const value=!!u.getScenic();u.setScenic(true);document.body.classList.add('scenic-capture');window.VoyagerDesktopLive=true;return value;})()");
                if (previous != "false" && previous != "true")
                {
                    if (confirm) WallpaperNotice("The preview is not ready for live wallpaper yet.", MessageBoxIcon.Warning);
                    return false;
                }
                if (IsDisposed || exitRequested) return false;
                livePreviousScenic = previous == "true";
                liveSurface = surface;
                liveAttachment = placement;
                surface = null;
                placement = null;
                // Keep the same browser, audio and flight state. The shell only owns a
                // disposable non-activating surface, never the preview/tray Form.
                Controls.Remove(web);
                liveSurface.Controls.Add(web);
                web.Dock = DockStyle.Fill;
                web.Enabled = false;
                web.Visible = true;
                liveSurface.Show();
                if (!liveAttachment.Place() || !liveAttachment.IsHealthy)
                    throw new InvalidOperationException("Explorer did not keep the wallpaper surface behind the icons.");
                ++visibilityGeneration;
                Hide();
                liveWatch.Start();
                if (confirm) tray.ShowBalloonTip(2200, "Live wallpaper started", "Use the Signal Voyager tray icon to stop it or return to the preview.", ToolTipIcon.Info);
                return true;
            }
            catch (Exception)
            {
                StopLiveWallpaper();
                if (confirm) WallpaperNotice("The live wallpaper could not attach safely. The normal preview is still available.", MessageBoxIcon.Warning);
                return false;
            }
            finally
            {
                if (placement != null) placement.Dispose();
                if (surface != null) surface.Dispose();
                liveBusy = false;
            }
        }

        private void CheckLiveWallpaper()
        {
            if (liveAttachment == null || liveBusy || liveAttachment.IsHealthy) return;
            StopLiveWallpaper();
            SuspendWhileHidden(visibilityGeneration);
            if (tray != null) tray.ShowBalloonTip(3400, "Live wallpaper stopped",
                "The desktop layer or monitor changed. Open the preview from the tray to start it again.", ToolTipIcon.Info);
        }

        private void StopLiveWallpaper()
        {
            var surface = liveSurface;
            var placement = liveAttachment;
            if (surface == null && placement == null) return;
            liveWatch.Stop();
            liveSurface = null;
            liveAttachment = null;
            ++visibilityGeneration;
            try
            {
                if (surface != null && !surface.IsDisposed) surface.Hide();
                if (!web.IsDisposed && surface != null && web.Parent == surface)
                {
                    surface.Controls.Remove(web);
                    if (!IsDisposed) Controls.Add(web);
                    web.Dock = DockStyle.Fill;
                    web.Enabled = true;
                    web.Visible = Visible;
                    if (!exitRequested) RestoreLiveScenic();
                }
            }
            finally
            {
                if (placement != null) placement.Dispose();
                if (surface != null) surface.Dispose();
            }
        }

        private async void RestoreLiveScenic()
        {
            if (IsDisposed || web.IsDisposed || web.CoreWebView2 == null) return;
            try
            {
                await web.CoreWebView2.ExecuteScriptAsync("window.VoyagerDesktopLive=false;document.body.classList.remove('scenic-capture');" +
                    "if(window.VoyagerUI)window.VoyagerUI.setScenic(" + (livePreviousScenic ? "true" : "false") + ")");
            }
            catch (InvalidOperationException) { }
            catch (COMException) { }
        }

        private static string WallpaperDir
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SignalVoyager", "Wallpaper"); }
        }

        private static string WallpaperFramePath { get { return Path.Combine(WallpaperDir, "Voyager-frame.bmp"); } }
        private static string WallpaperStatePath { get { return Path.Combine(WallpaperDir, "previous-picture.txt"); } }

        private void WallpaperNotice(string message, MessageBoxIcon icon)
        {
            if (Visible) MessageBox.Show(this, message, "Signal Voyager wallpaper", MessageBoxButtons.OK, icon);
            else if (tray != null) tray.ShowBalloonTip(3600, "Signal Voyager wallpaper", message,
                icon == MessageBoxIcon.Warning ? ToolTipIcon.Warning : ToolTipIcon.Info);
        }

        private async Task SetStaticWallpaperAsync()
        {
            if (!pageReady || wallpaperBusy || tray == null || IsDisposed || liveAttachment != null) return;
            wallpaperBusy = true;
            bool? previousScenic = null;
            IDesktopWallpaper desktop = null;
            try
            {
                desktop = CreateWallpaperControl();
                var original = ActivePicture(desktop);
                if (SamePath(original, WallpaperFramePath))
                {
                    WallpaperNotice("A Signal Voyager frame is already set. Restore the previous wallpaper before taking a new one.", MessageBoxIcon.Information);
                    return;
                }

                RestoreWindow();
                var result = MessageBox.Show(this,
                    "Use a still frame from this flight as the desktop wallpaper? It will not keep moving. " +
                    "Continue only if Windows Settings > Personalization > Background is set to Picture, not Spotlight or Slideshow. " +
                    "You can restore the previous picture from the tray.",
                    "Set static desktop frame", MessageBoxButtons.OKCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                if (result != DialogResult.OK) return;

                var core = web.CoreWebView2;
                var previous = await core.ExecuteScriptAsync(
                    "(() => { const u=window.VoyagerUI; if(!u||typeof u.getScenic!=='function'||typeof u.setScenic!=='function'||!window.Voyager||!window.Voyager.rendered)return null;" +
                    "const old=!!u.getScenic();document.body.classList.add('scenic-capture');try{u.setScenic(true);}catch(e){document.body.classList.remove('scenic-capture');throw e;}" +
                    "window.__voyagerCapturePaint=false;requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__voyagerCapturePaint=true;})));return old;})()");
                if (previous != "true" && previous != "false")
                    throw new InvalidOperationException("The scenic view is not available.");
                previousScenic = previous == "true";
                var sawPaint = false;
                for (int attempt = 0; attempt < 20 && !IsDisposed && Visible; ++attempt)
                {
                    if (await core.ExecuteScriptAsync("window.__voyagerCapturePaint") == "true") { sawPaint = true; break; }
                    await Task.Delay(65);
                }
                if (!sawPaint || IsDisposed || !Visible) return;

                using (var png = new MemoryStream())
                {
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, png);
                    if (IsDisposed || !Visible) return;
                    if (!SamePath(ActivePicture(desktop), original))
                    {
                        WallpaperNotice("Your wallpaper changed while the frame was being captured. No changes were made.", MessageBoxIcon.Information);
                        return;
                    }
                    Directory.CreateDirectory(WallpaperDir);
                    png.Position = 0;
                    using (var capture = Image.FromStream(png))
                    using (var bmp = new Bitmap(capture.Width, capture.Height, PixelFormat.Format24bppRgb))
                    {
                        using (var graphics = Graphics.FromImage(bmp))
                            graphics.DrawImageUnscaled(capture, 0, 0);
                        bmp.Save(WallpaperFramePath, ImageFormat.Bmp);
                    }
                    File.WriteAllText(WallpaperStatePath, original);
                    Marshal.ThrowExceptionForHR(desktop.SetWallpaper(null, WallpaperFramePath));
                }
                tray.ShowBalloonTip(2400, "Static desktop frame set", "Right-click the Signal Voyager tray icon to restore your previous wallpaper.", ToolTipIcon.Info);
            }
            catch (WallpaperNotSupportedException)
            {
                WallpaperNotice("Choose one existing local Picture as your current wallpaper in Windows Settings first. Solid colors, slideshows, mixed monitor pictures and unknown paths are not replaced.", MessageBoxIcon.Information);
            }
            catch (Exception)
            {
                WallpaperNotice("The desktop frame could not be applied. Check that the scenic view is ready and Windows allows wallpaper changes.", MessageBoxIcon.Warning);
            }
            finally
            {
                if (previousScenic.HasValue) RestoreScenicAfterCapture(previousScenic.Value);
                if (desktop != null) Marshal.ReleaseComObject(desktop);
                wallpaperBusy = false;
            }
        }

        private async void RestoreScenicAfterCapture(bool previous)
        {
            if (IsDisposed || web.CoreWebView2 == null) return;
            try
            {
                await web.CoreWebView2.ExecuteScriptAsync("document.body.classList.remove('scenic-capture');delete window.__voyagerCapturePaint;window.VoyagerUI.setScenic(" + (previous ? "true" : "false") + ")");
            }
            catch (InvalidOperationException) { }
            catch (COMException) { }
        }

        private void RestoreWallpaper()
        {
            if (tray == null || wallpaperBusy || liveAttachment != null || !File.Exists(WallpaperStatePath)) return;
            IDesktopWallpaper desktop = null;
            wallpaperBusy = true;
            try
            {
                desktop = CreateWallpaperControl();
                string current;
                try { current = ActivePicture(desktop); }
                catch (WallpaperNotSupportedException) { current = null; }
                if (!SamePath(current, WallpaperFramePath))
                {
                    WallpaperNotice("Signal Voyager is no longer the current wallpaper. Your current Windows background has been left alone.", MessageBoxIcon.Information);
                    return;
                }
                var previous = File.ReadAllText(WallpaperStatePath);
                if (!IsLocalPicture(previous) || SamePath(previous, WallpaperFramePath))
                {
                    WallpaperNotice("The previous wallpaper file is no longer available. Choose a new background in Windows Settings.", MessageBoxIcon.Information);
                    return;
                }
                Marshal.ThrowExceptionForHR(desktop.SetWallpaper(null, previous));
                try { File.Delete(WallpaperStatePath); File.Delete(WallpaperFramePath); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
                tray.ShowBalloonTip(2400, "Wallpaper restored", "The previous Windows picture has been restored.", ToolTipIcon.Info);
            }
            catch (Exception)
            {
                WallpaperNotice("Windows could not restore the previous picture. No alternative background was applied.", MessageBoxIcon.Warning);
            }
            finally
            {
                if (desktop != null) Marshal.ReleaseComObject(desktop);
                wallpaperBusy = false;
            }
        }

        private static bool SamePath(string left, string right)
        {
            return !String.IsNullOrEmpty(left) && !String.IsNullOrEmpty(right) &&
                String.Equals(left, right, StringComparison.OrdinalIgnoreCase);
        }

        private static bool IsLocalPicture(string path)
        {
            return !String.IsNullOrEmpty(path) && path.Length >= 3 && Char.IsLetter(path[0]) &&
                path[1] == ':' && path[2] == '\\' && File.Exists(path);
        }

        private static IDesktopWallpaper CreateWallpaperControl()
        {
            // CLSID_DesktopWallpaper from the Windows SDK, not shell window injection.
            return (IDesktopWallpaper)Activator.CreateInstance(
                Type.GetTypeFromCLSID(new Guid("C2CF3110-460E-4FC1-B9D0-8A1C0C9CC4BD"), true));
        }

        private static string ActivePicture(IDesktopWallpaper desktop)
        {
            uint status;
            Marshal.ThrowExceptionForHR(desktop.GetStatus(out status));
            if ((status & 6) != 0) throw new WallpaperNotSupportedException(); // DSS_SLIDESHOW / DSS_DISABLED_BY_REMOTE_SESSION.
            IntPtr value;
            var result = desktop.GetWallpaper(null, out value);
            try
            {
                Marshal.ThrowExceptionForHR(result);
                var path = Marshal.PtrToStringUni(value);
                if (result != 0 || !IsLocalPicture(path)) throw new WallpaperNotSupportedException();
                return path;
            }
            finally { if (value != IntPtr.Zero) Marshal.FreeCoTaskMem(value); }
        }

        private sealed class WallpaperNotSupportedException : Exception { }

        // Vtable follows IDesktopWallpaper in the Windows SDK (shobjidl_core.h).
        [ComImport, Guid("B92B56A9-8B55-4E14-9A89-0199BBB6F93B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IDesktopWallpaper
        {
            [PreserveSig] int SetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitor, [MarshalAs(UnmanagedType.LPWStr)] string file);
            [PreserveSig] int GetWallpaper([MarshalAs(UnmanagedType.LPWStr)] string monitor, out IntPtr file);
            [PreserveSig] int GetMonitorDevicePathAt(uint index, out IntPtr monitor);
            [PreserveSig] int GetMonitorDevicePathCount(out uint count);
            [PreserveSig] int GetMonitorRECT([MarshalAs(UnmanagedType.LPWStr)] string monitor, out NativeRect rect);
            [PreserveSig] int SetBackgroundColor(uint color);
            [PreserveSig] int GetBackgroundColor(out uint color);
            [PreserveSig] int SetPosition(uint position);
            [PreserveSig] int GetPosition(out uint position);
            [PreserveSig] int SetSlideshow(IntPtr items);
            [PreserveSig] int GetSlideshow(out IntPtr items);
            [PreserveSig] int SetSlideshowOptions(uint options, uint tick);
            [PreserveSig] int GetSlideshowOptions(out uint options, out uint tick);
            [PreserveSig] int AdvanceSlideshow([MarshalAs(UnmanagedType.LPWStr)] string monitor, uint direction);
            [PreserveSig] int GetStatus(out uint state);
            [PreserveSig] int Enable([MarshalAs(UnmanagedType.Bool)] bool enabled);
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct NativeRect { internal int Left, Top, Right, Bottom; }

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
                core.WebMessageReceived += async delegate(object s, CoreWebView2WebMessageReceivedEventArgs message)
                {
                    if (!IsAppUri(message.Source)) return;
                    try
                    {
                        var command = message.TryGetWebMessageAsString();
                        if (String.Equals(message.Source, Home, StringComparison.Ordinal))
                        {
                            if (command == "signal-voyager:system-audio-off" && outputMonitor != null) SetSystemOutput(false);
                            if (smokeReport == null && Visible && command == "signal-voyager:system-audio-on")
                                SetSystemOutput(true);
                        }
                        if (command == "signal-voyager:fullscreen" || (command == "signal-voyager:exit-fullscreen" && fullscreen)) ToggleFullscreen();
                        if (smokeReport == null && Visible && command == "signal-voyager:desktop-wallpaper" &&
                            String.Equals(message.Source, Home, StringComparison.Ordinal)) await SetStaticWallpaperAsync();
                        if (smokeReport == null && Visible && command == "signal-voyager:live-wallpaper" &&
                            String.Equals(message.Source, Home, StringComparison.Ordinal)) await StartLiveWallpaperAsync(true);
                    }
                    catch (ArgumentException) { }
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "if(location.origin==='https://signal-voyager.local'&&window===top){Object.defineProperty(window,'VoyagerNative',{value:true});" +
                    "addEventListener('keydown', e => { if(!e.isTrusted||e.repeat)return;if(e.key==='F11'){ e.preventDefault(); chrome.webview.postMessage('signal-voyager:fullscreen'); } else if(e.key==='Escape'){ chrome.webview.postMessage('signal-voyager:exit-fullscreen'); } });}");
                core.NavigationCompleted += async delegate(object s, CoreWebView2NavigationCompletedEventArgs completed)
                {
                    if (!completed.IsSuccess) { Fail("The bundled flight page could not load: " + completed.WebErrorStatus); return; }
                    loading.Visible = false;
                    pageReady = true;
                    if (!Visible && tray != null) SuspendWhileHidden(visibilityGeneration);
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
                        "(() => { const v=window.Voyager;const c=document.getElementById('flight-canvas');const gl=c&&c.getContext('webgl2');return {title:document.title,webgl2:!!gl,contextLost:!!(gl&&gl.isContextLost()),ready:!!(v&&v.rendered),flightSeconds:v&&v.seconds||0,triangles:v&&v.triangles||0,scene:v&&v.sector,canvas:[c&&c.width,c&&c.height]};})()");
                    if (value.Contains("\"ready\":true") && value.Contains("\"webgl2\":true") &&
                        value.Contains("\"contextLost\":false")) break;
                    await Task.Delay(400);
                }
                bool passed = !String.IsNullOrEmpty(value) && value.Contains("\"ready\":true") && value.Contains("\"webgl2\":true") && value.Contains("\"contextLost\":false");
                string performance = "null";
                if (passed)
                {
                    await web.CoreWebView2.ExecuteScriptAsync(
                        "(() => {const a=[], flightBefore=window.Voyager?.seconds||0;let first=-1,last=-1;window.__voyagerNativeQA=null;const tick=t=>{if(first<0) first=t;if(last>=0)a.push(t-last);last=t;if(t-first<4000)requestAnimationFrame(tick);else{const s=[...a].sort((x,y)=>x-y),q=p=>s[Math.max(0,Math.ceil(p*s.length)-1)];const flightAfter=window.Voyager?.seconds||0,gl=document.getElementById('flight-canvas')?.getContext('webgl2'),webglHealthy=!!(gl&&!gl.isContextLost());window.__voyagerNativeQA={frames:a.length,flightBefore,flightAfter,flightAdvanced:flightAfter-flightBefore>.35,webglHealthy,medianFps:1000/q(.5),medianMs:q(.5),p95Ms:q(.95),worstMs:q(1),viewport:[innerWidth,innerHeight],visibility:document.visibilityState,focused:document.hasFocus(),mode:'default rear view, automated offscreen'};}};requestAnimationFrame(tick);})()");
                    for (int attempt = 0; attempt < 15; attempt++)
                    {
                        await Task.Delay(500);
                        performance = await web.CoreWebView2.ExecuteScriptAsync("window.__voyagerNativeQA");
                        if (!String.IsNullOrEmpty(performance) && performance != "null") break;
                    }
                    passed = !String.IsNullOrEmpty(performance) && performance.Contains("\"flightAdvanced\":true") &&
                        performance.Contains("\"webglHealthy\":true");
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
            if (liveAttachment != null) return;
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
            exitRequested = true;
            Close();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                StopLiveWallpaper();
                if (outputMonitor != null) SetSystemOutput(false);
                liveWatch.Dispose();
                watchdog.Dispose();
                if (tray != null) { tray.Visible = false; tray.Dispose(); }
                if (trayMenu != null) trayMenu.Dispose();
                if (trayIcon != null) trayIcon.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
