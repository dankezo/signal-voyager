SIGNAL VOYAGER - WINDOWS X64 PORTABLE

1. Extract the entire ZIP to a normal writable folder.
2. Double-click Signal-Voyager.exe. Keep its assets folder and the three WebView2 DLLs together.
3. Choose Demo audio or Open local audio in the cockpit. H hides/restores the HUD, I opens ship inspection, and F11 toggles fullscreen. Escape returns to the window.
4. X or Alt+F4 hides the window in the Windows notification area without exiting. Open the up-arrow (^) if you cannot see the icon. Double-click the Signal Voyager icon to reopen, or right-click > Exit Signal Voyager to stop it. WebView2 is asked to suspend when hidden; animation/audio does not continue as a live wallpaper in the tray.

Optional static desktop frame: set Windows Settings > Personalization > Background to Picture with one existing image saved locally (the same picture on all monitors). Right-click the tray icon > Set static desktop frame and confirm. This saves a still frame without the HUD, applies it as the Windows wallpaper, and remembers your previous file privately. Restore previous wallpaper in the tray only changes the desktop if the Signal Voyager frame is still current and the old picture is still available; later changes you made yourself are left alone. Do not use this from Spotlight, Slideshow, solid-color, or mixed-monitor configurations. Exiting the app does not change your background. For animated wallpaper, import the separate Web edition in Wallpaper Engine; the native tray app itself is a viewer and can apply a still only.

Requirements: 64-bit Windows 10/11, .NET Framework 4.6.2 or later and the Microsoft Edge WebView2 Evergreen Runtime. Windows 11 normally includes the runtime. If it is missing, get it from Microsoft:
https://developer.microsoft.com/microsoft-edge/webview2/

This executable is unsigned. Windows SmartScreen may show a warning. There is no installer, service, startup registration, or sound upload. The app uses the system WebView2 Runtime without opening an Edge browser window. Windows system-audio loopback is not provided; use a local file/demo inside the cockpit. Preferences are stored in %LOCALAPPDATA%\SignalVoyager\WebView2. The optional still and prior-picture path are stored locally in %LOCALAPPDATA%\SignalVoyager\Wallpaper.

SHA256SUMS.txt lists the files in the portable bundle. WebView2 license and notices are included separately.
