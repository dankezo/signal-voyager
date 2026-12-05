using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace SignalVoyager.Native
{
    // Best-effort Explorer composition only. No shell process hooks, persistence, or
    // changes to the configured Windows wallpaper. The only window we alter is ours.
    internal sealed class DesktopAttachment : IDisposable
    {
        private const int GwlStyle = -16, GwlExStyle = -20;
        private const uint WsChild = 0x40000000, WsPopup = 0x80000000, WsCaption = 0x00C00000;
        private const uint WsExNoRedirection = 0x00200000, WsExLayered = 0x00080000;
        private const uint WsExAppWindow = 0x00040000, WsExTopmost = 0x00000008;
        private const uint WsExNoActivate = 0x08000000, WsExToolWindow = 0x00000080;
        private const uint FrameChanged = 0x0020, NoActivate = 0x0010, NoOwnerZOrder = 0x0200;
        private const uint GwNext = 2, SmtoAbortIfHung = 2, SmtoErrorOnExit = 32;
        private const uint SpawnWorker = 0x052C; // Explorer-private; intentionally opt-in only.
        private static readonly IntPtr Bottom = new IntPtr(1);
        private readonly IntPtr parent, icons, worker, handle;
        private readonly bool raised;
        private readonly Rectangle screen;
        private readonly uint originalStyle, originalExStyle;
        private bool disposed;

        private DesktopAttachment(IntPtr child, Layer layer, Rectangle bounds, uint style, uint exStyle)
        {
            handle = child; parent = layer.Parent; icons = layer.Icons; worker = layer.Worker;
            raised = layer.Raised; screen = bounds; originalStyle = style; originalExStyle = exStyle;
        }

        internal static bool TryAttach(LiveDesktopSurface surface, IntPtr rendererHandle,
            out DesktopAttachment result, out string error)
        {
            result = null;
            error = "This Windows desktop does not expose a compatible wallpaper layer. The normal preview is still available.";
            var monitors = Screen.AllScreens;
            if (monitors.Length != 1)
            {
                error = "Live wallpaper currently supports one active monitor. The normal preview is still available.";
                return false;
            }
            var bounds = monitors[0].Bounds;
            var shell = GetShellWindow();
            var progman = FindWindow("Progman", null);
            uint shellPid;
            GetWindowThreadProcessId(shell, out shellPid);
            if (shell == IntPtr.Zero || progman == IntPtr.Zero || shellPid == 0 ||
                !OwnsWindow(progman, shellPid)) return false;

            Layer layer;
            if (!FindLayer(progman, shellPid, bounds, out layer))
            {
                // Modern Explorer accepts 0xD/1; older versions generally use 0/0.
                // Don't restart Explorer or mutate any shell HWND's styles/order.
                var modern = HasStyle(progman, GwlExStyle, WsExNoRedirection);
                UIntPtr ignored;
                SendMessageTimeout(progman, SpawnWorker, new UIntPtr(modern ? 13u : 0u),
                    new IntPtr(modern ? 1 : 0), SmtoAbortIfHung | SmtoErrorOnExit, 500, out ignored);
                if (!FindLayer(progman, shellPid, bounds, out layer)) return false;
            }

            var child = surface.Handle;
            var parentDpi = GetWindowDpiAwarenessContext(layer.Parent);
            if (!AreDpiAwarenessContextsEqual(parentDpi, GetWindowDpiAwarenessContext(child)) ||
                !AreDpiAwarenessContextsEqual(parentDpi, GetWindowDpiAwarenessContext(rendererHandle)))
            {
                error = "The desktop and preview use different display scaling modes. Live wallpaper could not attach safely.";
                return false;
            }

            uint style = ReadStyle(child, GwlStyle), ex = ReadStyle(child, GwlExStyle);
            var placement = new DesktopAttachment(child, layer, bounds, style, ex);
            // A cross-process SetParent may report previous NULL even on success.
            // Verify the resulting relationship directly instead of treating NULL as failure.
            if (!WriteStyle(child, GwlStyle, (style & ~(WsPopup | WsCaption)) | WsChild) ||
                !WriteStyle(child, GwlExStyle, (ex & ~(WsExAppWindow | WsExTopmost)) |
                    WsExNoActivate | WsExToolWindow | (layer.Raised ? WsExLayered : 0)))
            {
                placement.Dispose();
                return false;
            }
            SetParent(child, layer.Parent);
            if (GetParent(child) != layer.Parent ||
                (layer.Raised && !SetLayeredWindowAttributes(child, 0, 255, 2)) ||
                !placement.Place() || !placement.IsCorrectlyOrdered())
            {
                placement.Dispose();
                return false;
            }
            result = placement;
            return true;
        }

        internal bool Place()
        {
            if (disposed || GetParent(handle) != parent) return false;
            var origin = new Point();
            if (!ClientToScreen(parent, ref origin)) return false;
            return SetWindowPos(handle, raised ? icons : Bottom, screen.Left - origin.X, screen.Top - origin.Y,
                screen.Width, screen.Height, NoActivate | NoOwnerZOrder | FrameChanged);
        }

        internal bool IsHealthy
        {
            get
            {
                if (disposed || !IsWindow(handle) || !IsWindow(parent) || !IsWindow(icons) || !IsWindow(worker) ||
                    GetParent(handle) != parent || !IsWindowVisible(handle)) return false;
                var monitors = Screen.AllScreens;
                if (monitors.Length != 1 || monitors[0].Bounds != screen) return false;
                return IsCorrectlyOrdered();
            }
        }

        internal bool IsCorrectlyOrdered()
        {
            if (!raised) return Below(icons, worker) && GetParent(handle) == worker;
            return Below(icons, handle) && Below(handle, worker) &&
                !HasStyle(handle, GwlExStyle, WsExAppWindow | WsExTopmost);
        }

        private static bool Below(IntPtr above, IntPtr target)
        {
            if (above == IntPtr.Zero || target == IntPtr.Zero) return false;
            for (int i = 0; i < 160 && above != IntPtr.Zero; i++)
            {
                above = GetWindow(above, GwNext);
                if (above == target) return true;
            }
            return false;
        }

        private static bool FindLayer(IntPtr progman, uint shellPid, Rectangle bounds, out Layer layer)
        {
            layer = new Layer();
            if (HasStyle(progman, GwlExStyle, WsExNoRedirection))
            {
                var icons = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
                var worker = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
                if (OwnsWindow(icons, shellPid) && OwnsWindow(worker, shellPid) &&
                    Below(icons, worker) && IsWindowVisible(progman) && Covers(progman, bounds))
                {
                    layer = new Layer { Parent = progman, Worker = worker, Icons = icons, Raised = true };
                    return true;
                }
                return false;
            }

            Layer match = new Layer();
            EnumWindows(delegate(IntPtr top, IntPtr state)
            {
                if (!OwnsWindow(top, shellPid) ||
                    FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null) == IntPtr.Zero) return true;
                var worker = FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
                if (!OwnsWindow(worker, shellPid) || !Below(top, worker) || !IsWindowVisible(worker) ||
                    !Covers(worker, bounds) || FindWindowEx(worker, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return true;
                match = new Layer { Parent = worker, Worker = worker, Icons = top };
                return false;
            }, IntPtr.Zero);
            if (match.Parent == IntPtr.Zero) return false;
            layer = match;
            return true;
        }

        private static bool Covers(IntPtr window, Rectangle bounds)
        {
            Rect rect;
            return GetWindowRect(window, out rect) && rect.Left <= bounds.Left && rect.Top <= bounds.Top &&
                rect.Right >= bounds.Right && rect.Bottom >= bounds.Bottom;
        }

        private static bool OwnsWindow(IntPtr window, uint pid)
        {
            if (window == IntPtr.Zero || !IsWindow(window)) return false;
            uint owner;
            return GetWindowThreadProcessId(window, out owner) != 0 && owner == pid;
        }

        private static uint ReadStyle(IntPtr h, int index) { return unchecked((uint)GetWindowLongPtr(h, index).ToInt64()); }
        private static bool HasStyle(IntPtr h, int index, uint bits) { return (ReadStyle(h, index) & bits) != 0; }

        private static bool WriteStyle(IntPtr h, int index, uint style)
        {
            SetLastError(0);
            return SetWindowLongPtr(h, index, new IntPtr(unchecked((int)style))) != IntPtr.Zero ||
                Marshal.GetLastWin32Error() == 0;
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            if (!IsWindow(handle)) return;
            ShowWindow(handle, 0);
            if (GetParent(handle) == parent) SetParent(handle, IntPtr.Zero);
            WriteStyle(handle, GwlStyle, originalStyle);
            WriteStyle(handle, GwlExStyle, originalExStyle);
        }

        private struct Layer { internal IntPtr Parent, Worker, Icons; internal bool Raised; }
        [StructLayout(LayoutKind.Sequential)] private struct Rect { internal int Left, Top, Right, Bottom; }
        private delegate bool EnumWindowsProc(IntPtr window, IntPtr state);
        [DllImport("user32.dll")] private static extern IntPtr GetShellWindow();
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string cls, string name);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string name);
        [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint command);
        [DllImport("user32.dll")] private static extern IntPtr GetParent(IntPtr window);
        [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetParent(IntPtr child, IntPtr parent);
        [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr state);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Rect rect);
        [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr window, ref Point point);
        [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int cx, int cy, uint flags);
        [DllImport("user32.dll")] private static extern bool SetLayeredWindowAttributes(IntPtr window, uint key, byte alpha, uint flags);
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int mode);
        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);
        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW", SetLastError = true)] private static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
        [DllImport("kernel32.dll")] private static extern void SetLastError(uint error);
        [DllImport("user32.dll")] private static extern IntPtr GetWindowDpiAwarenessContext(IntPtr window);
        [DllImport("user32.dll")] private static extern bool AreDpiAwarenessContextsEqual(IntPtr first, IntPtr second);
        [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, UIntPtr w, IntPtr l, uint flags, uint timeout, out UIntPtr result);
    }

    internal sealed class LiveDesktopSurface : Form
    {
        internal LiveDesktopSurface(Color background)
        {
            BackColor = background;
            Text = "Signal Voyager live wallpaper";
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = false;
        }

        protected override bool ShowWithoutActivation { get { return true; } }
        protected override CreateParams CreateParams
        {
            get
            {
                var p = base.CreateParams;
                p.ExStyle |= 0x08000080; // WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW.
                p.ExStyle &= ~0x00040008; // Neither WS_EX_APPWINDOW nor WS_EX_TOPMOST.
                return p;
            }
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x0084) { m.Result = new IntPtr(-1); return; } // WM_NCHITTEST, HTTRANSPARENT.
            if (m.Msg == 0x0021) { m.Result = new IntPtr(4); return; } // WM_MOUSEACTIVATE, MA_NOACTIVATEANDEAT.
            base.WndProc(ref m);
        }
    }
}
