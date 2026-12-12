using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Media;
using System.Net;
#if DISCORDIA_ONLINE
using System.Collections.Generic;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
#endif
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("DISCÓRDIA")]
[assembly: System.Reflection.AssemblyProduct("DISCÓRDIA")]
[assembly: System.Reflection.AssemblyCompany("HonorioWork")]
[assembly: System.Reflection.AssemblyVersion("2.0.2.0")]
[assembly: System.Reflection.AssemblyFileVersion("2.0.2.0")]

namespace RodaWindows
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new RodaWindow());
        }
    }

    internal sealed class RodaWindow : Form
    {
        private const string CurrentVersion = "2.0.2";
        private const string AppName = "DISCÓRDIA Beta";
        private const string PreviewOrigin = "https://discordia.local";
#if DISCORDIA_ONLINE
        private const string DefaultAppSite = "https://honoriowork.github.io/roda";
#else
        private const string DefaultAppSite = PreviewOrigin;
#endif
        private const int RestoreHotKeyId = 1;
        private const int WmHotKey = 0x0312;
        private const uint RestoreHotKeyModifiers = 0x4000 | 0x0002 | 0x0004; // No repeat, Ctrl, Shift.
        private readonly WebView2 webView;
        private readonly Label startupStatus;
        private readonly NotifyIcon trayIcon;
        private readonly ToolStripMenuItem restoreHotKeyMenu;
        private IntPtr restoreHotKeyWindow;
        private SoundPlayer callRingtone;
        private MemoryStream callRingtoneStream;
        private readonly Timer callRingtoneTimeout;
        private bool allowExit;
        private bool trayHintShown;
        private bool lowMemoryMode;
        private bool memoryModeApplied;

        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

        [DllImport("user32.dll")]
        private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr window, int id);

        public RodaWindow()
        {
            Text = AppName;
            StartPosition = FormStartPosition.Manual;
            Size = new Size(1180, 700);
            MinimumSize = new Size(420, 520);
            BackColor = Color.FromArgb(12, 17, 24);
            AutoScaleMode = AutoScaleMode.Dpi;
            FormBorderStyle = FormBorderStyle.Sizable;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            trayIcon = new NotifyIcon
            {
                Icon = Icon,
                Text = AppName,
                Visible = true
            };
            trayIcon.BalloonTipClicked += delegate { RestoreWindow(); };
            trayIcon.DoubleClick += delegate { RestoreWindow(); };
            ContextMenuStrip trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add("Abrir DISCÓRDIA", null, delegate { RestoreWindow(); });
            restoreHotKeyMenu = new ToolStripMenuItem("Atalho global para abrir (Ctrl+Shift+F9)");
            restoreHotKeyMenu.Click += delegate { ToggleRestoreHotKey(); };
            trayMenu.Items.Add(restoreHotKeyMenu);
            trayMenu.Items.Add("Sair da DISCÓRDIA", null, delegate { ExitRoda(); });
            trayIcon.ContextMenuStrip = trayMenu;
            callRingtoneTimeout = new Timer { Interval = 65000 };
            callRingtoneTimeout.Tick += delegate { StopIncomingRingtone(); };

            webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(12, 17, 24),
                Visible = false
            };
            startupStatus = new Label
            {
                Dock = DockStyle.Fill,
                TextAlign = ContentAlignment.MiddleCenter,
                ForeColor = Color.Gainsboro,
                BackColor = Color.FromArgb(12, 17, 24),
                Font = new Font("Segoe UI", 12),
                Text = "Abrindo a DISCÓRDIA…"
            };
            Controls.Add(webView);
            Controls.Add(startupStatus);
            HandleCreated += delegate { ApplyTitleBar(true); };
            Load += delegate { FitAndCenterWindow(); };
            Activated += delegate
            {
                SetMemoryMode(false);
                PostWindowState("RODA_FOREGROUND");
            };
            Deactivate += delegate { SetMemoryMode(true); };
            Resize += delegate
            {
                bool background = WindowState == FormWindowState.Minimized;
                SetMemoryMode(background);
                PostWindowState(background ? "RODA_BACKGROUND" : "RODA_FOREGROUND");
            };
            Shown += InitializeRoda;
        }

        private void ToggleRestoreHotKey()
        {
            if (restoreHotKeyWindow != IntPtr.Zero)
            {
                ReleaseRestoreHotKey();
                return;
            }

            if (IsHandleCreated && RegisterHotKey(Handle, RestoreHotKeyId, RestoreHotKeyModifiers, (uint)Keys.F9))
            {
                restoreHotKeyWindow = Handle;
                restoreHotKeyMenu.Checked = true;
                return;
            }

            trayIcon.ShowBalloonTip(4000, "Atalho indisponível", "Ctrl+Shift+F9 pode estar em uso pelo Windows ou por outro aplicativo.", ToolTipIcon.Warning);
        }

        private void ReleaseRestoreHotKey()
        {
            if (restoreHotKeyWindow == IntPtr.Zero) return;
            UnregisterHotKey(restoreHotKeyWindow, RestoreHotKeyId);
            restoreHotKeyWindow = IntPtr.Zero;
            restoreHotKeyMenu.Checked = false;
        }

        protected override void WndProc(ref Message message)
        {
            if (message.Msg == WmHotKey && message.WParam.ToInt32() == RestoreHotKeyId && restoreHotKeyWindow != IntPtr.Zero)
            {
                RestoreWindow();
                return;
            }
            base.WndProc(ref message);
        }

        protected override void OnHandleDestroyed(EventArgs args)
        {
            ReleaseRestoreHotKey();
            base.OnHandleDestroyed(args);
        }

        private void FitAndCenterWindow()
        {
            Rectangle workArea = Screen.FromPoint(Cursor.Position).WorkingArea;
            int availableWidth = Math.Max(1, workArea.Width - 32);
            int availableHeight = Math.Max(1, workArea.Height - 32);
            int width = Math.Min(1180, (int)Math.Floor(workArea.Width * 0.88));
            int height = Math.Min(700, (int)Math.Floor(workArea.Height * 0.90));

            width = Math.Min(availableWidth, Math.Max(Math.Min(900, availableWidth), width));
            height = Math.Min(availableHeight, Math.Max(Math.Min(560, availableHeight), height));
            Bounds = new Rectangle(
                workArea.Left + (workArea.Width - width) / 2,
                workArea.Top + (workArea.Height - height) / 2,
                width,
                height);
        }

        private void ApplyTitleBar(bool dark)
        {
            try
            {
                int enabled = dark ? 1 : 0;
                if (DwmSetWindowAttribute(Handle, 20, ref enabled, sizeof(int)) != 0)
                    DwmSetWindowAttribute(Handle, 19, ref enabled, sizeof(int));
                Color background = dark ? Color.FromArgb(12, 17, 24) : Color.FromArgb(242, 243, 245);
                int caption = dark ? 0x001B1818 : 0x00F5F3F2;
                int captionText = dark ? 0x00F5F5F5 : 0x00222222;
                DwmSetWindowAttribute(Handle, 35, ref caption, sizeof(int));
                DwmSetWindowAttribute(Handle, 36, ref captionText, sizeof(int));
                BackColor = background;
                startupStatus.BackColor = background;
                startupStatus.ForeColor = dark ? Color.Gainsboro : Color.FromArgb(30, 31, 34);
                webView.DefaultBackgroundColor = background;
            }
            catch { }
        }

        private async void InitializeRoda(object sender, EventArgs args)
        {
            Shown -= InitializeRoda;
            try
            {
                startupStatus.Text = "Abrindo a DISCÓRDIA…";
#if DISCORDIA_ONLINE
                if (await TryInstallUpdateAsync()) return;
                if (IsDisposed || Disposing) return;
#endif

                string dataFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "DiscordiaBeta",
                    "WebView2");
                Directory.CreateDirectory(dataFolder);

                CoreWebView2Environment environment =
                    await CoreWebView2Environment.CreateAsync(null, dataFolder);
                await webView.EnsureCoreWebView2Async(environment);

                CoreWebView2 core = webView.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.IsZoomControlEnabled = true;
                core.Settings.UserAgent = core.Settings.UserAgent + " RodaWindows/" + CurrentVersion;
                string appOrigin = ReadBetaOrigin();
                if (appOrigin == PreviewOrigin)
                    core.SetVirtualHostNameToFolderMapping("discordia.local",
                        Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web"), CoreWebView2HostResourceAccessKind.DenyCors);
                core.NavigationStarting += delegate(object navigationSender, CoreWebView2NavigationStartingEventArgs navigation)
                {
                    if (IsAppOrigin(navigation.Uri, appOrigin)) return;
                    navigation.Cancel = true;
                    if (navigation.IsUserInitiated) OpenExternal(navigation.Uri);
                };
                core.NavigationCompleted += delegate
                {
                    bool background = !Visible || WindowState == FormWindowState.Minimized;
                    SetMemoryMode(background || !ContainsFocus);
                    PostWindowState(background ? "RODA_BACKGROUND" : "RODA_FOREGROUND");
                };

                core.NewWindowRequested += delegate(object requestSender, CoreWebView2NewWindowRequestedEventArgs request)
                {
                    request.Handled = true;
                    if (IsAppOrigin(request.Uri, appOrigin)) core.Navigate(request.Uri);
                    else if (request.IsUserInitiated) OpenExternal(request.Uri);
                };
                core.ProcessFailed += delegate
                {
                    BeginInvoke(new Action(delegate { ShowFailure("O aplicativo encontrou uma falha. Feche e abra a DISCÓRDIA novamente."); }));
                };
                core.WebMessageReceived += delegate(object messageSender, CoreWebView2WebMessageReceivedEventArgs message)
                {
                    try
                    {
                        if (!IsAppOrigin(message.Source, appOrigin)) return;
                        string value = message.TryGetWebMessageAsString();
                        string[] parts = value.Split(new[] { '\t' }, 3);
                        if (value == "RODA_CALL_STOP")
                        {
                            BeginInvoke(new Action(StopIncomingRingtone));
                        }
                        else if (parts.Length == 3 && parts[0] == "RODA_CALL_START")
                        {
                            BeginInvoke(new Action(StartIncomingRingtone));
                        }
                        else if (parts.Length == 3 && parts[0] == "RODA_NOTIFY")
                        {
                            trayIcon.BalloonTipTitle = parts[1];
                            trayIcon.BalloonTipText = parts[2];
                            trayIcon.BalloonTipIcon = ToolTipIcon.Info;
                            trayIcon.ShowBalloonTip(10000);
                        }
                        else if (parts.Length >= 2 && parts[0] == "RODA_THEME")
                        {
                            bool dark = !string.Equals(parts[1], "light", StringComparison.OrdinalIgnoreCase);
                            BeginInvoke(new Action(delegate { ApplyTitleBar(dark); }));
                        }
                    }
                    catch { }
                };

                startupStatus.Visible = false;
                webView.Visible = true;
                string page = appOrigin + "/index.html?app=windows&beta=1&versao=" + CurrentVersion;
                if (appOrigin != PreviewOrigin)
                    page += "&launch=" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                core.Navigate(page);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                ShowFailure("O componente WebView2 do Windows não foi encontrado. Atualize o Microsoft Edge ou instale o WebView2 Runtime e abra a DISCÓRDIA novamente.");
            }
            catch (Exception)
            {
                ShowFailure("Não foi possível abrir a DISCÓRDIA. Confira a conexão com a internet e tente novamente.");
            }
        }

#if DISCORDIA_ONLINE
        private async Task<bool> TryInstallUpdateAsync()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string installed = Path.Combine(local, "DiscordiaBetaApp", "Discordia.exe");
            string profile = Path.Combine(local, "DiscordiaBeta");
            if (!string.Equals(Application.ExecutablePath, installed, StringComparison.OrdinalIgnoreCase) ||
                File.Exists(Path.Combine(profile, "beta-origin.txt"))) return false;

            string stagedFile = null;
            bool launched = false;
            try
            {
                string updates = Path.Combine(profile, "Updates");
                Directory.CreateDirectory(updates);
                using (File.Open(Path.Combine(updates, "update.lock"), FileMode.OpenOrCreate, FileAccess.Write, FileShare.None))
                using (var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }))
                {
                    client.Timeout = TimeSpan.FromSeconds(3);
                    client.MaxResponseContentBufferSize = 4096;
                    client.DefaultRequestHeaders.CacheControl = new System.Net.Http.Headers.CacheControlHeaderValue { NoCache = true };
                    string json = await client.GetStringAsync(DefaultAppSite + "/updates/discordia-windows.json?t=" + DateTimeOffset.UtcNow.ToUnixTimeSeconds());
                    var release = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(json);
                    string versionText, expectedHash;
                    Version available;
                    if (release == null || !release.TryGetValue("version", out versionText) ||
                        !Regex.IsMatch(versionText, @"\A\d{1,3}\.\d{1,3}\.\d{1,5}\z") ||
                        !Version.TryParse(versionText, out available) || available <= new Version(CurrentVersion) ||
                        !release.TryGetValue("sha256", out expectedHash) ||
                        !Regex.IsMatch(expectedHash, @"\A[a-fA-F0-9]{64}\z")) return false;

                    string attempt = Path.Combine(updates, "attempt-" + versionText + ".txt");
                    if (File.Exists(attempt) && File.GetLastWriteTimeUtc(attempt) > DateTime.UtcNow.AddHours(-6))
                        return false;

                    startupStatus.Text = "Baixando a atualização " + versionText + "…";
                    string filename = "Discordia-Beta-Setup-" + versionText + ".msi";
                    byte[] package;
                    using (var download = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }))
                    {
                        download.Timeout = TimeSpan.FromSeconds(20);
                        download.MaxResponseContentBufferSize = 32 * 1024 * 1024;
                        package = await download.GetByteArrayAsync(DefaultAppSite + "/downloads/" + filename);
                    }
                    using (SHA256 sha = SHA256.Create())
                    {
                        string actual = BitConverter.ToString(sha.ComputeHash(package)).Replace("-", "");
                        if (!string.Equals(actual, expectedHash, StringComparison.OrdinalIgnoreCase)) return false;
                    }
                    if (IsDisposed || Disposing) return false;

                    stagedFile = Path.Combine(updates, Guid.NewGuid().ToString("N") + ".msi");
                    File.WriteAllBytes(stagedFile, package);
                    File.WriteAllText(attempt, DateTime.UtcNow.ToString("O"));
                    using (Process installer = Process.Start(new ProcessStartInfo
                    {
                        FileName = Path.Combine(Environment.SystemDirectory, "msiexec.exe"),
                        Arguments = "/i \"" + stagedFile + "\" /passive /norestart",
                        UseShellExecute = true
                    }))
                    {
                        launched = installer != null;
                    }
                    if (launched)
                    {
                        allowExit = true;
                        Close();
                        return true;
                    }
                }
            }
            catch (Exception)
            {
                // Network or installer failure must allow the current version to open.
            }
            finally
            {
                if (!launched && stagedFile != null)
                    try { File.Delete(stagedFile); } catch (IOException) { } catch (UnauthorizedAccessException) { }
                if (!IsDisposed && !Disposing) startupStatus.Text = "Abrindo a DISCÓRDIA…";
            }
            return false;
        }
#endif

        private static string ReadBetaOrigin()
        {
            string file = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DiscordiaBeta", "beta-origin.txt");
            if (!File.Exists(file)) return DefaultAppSite;
            Uri uri;
            if (!Uri.TryCreate(File.ReadAllText(file).Trim(), UriKind.Absolute, out uri) ||
                uri.Scheme != Uri.UriSchemeHttps || uri.IsLoopback || uri.UserInfo.Length != 0 ||
                uri.AbsolutePath != "/" || uri.Query.Length != 0 || uri.Fragment.Length != 0 ||
                string.Equals(uri.Host, "honoriowork.github.io", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Informe a origem HTTPS isolada do Beta.");
            return uri.GetLeftPart(UriPartial.Authority);
        }

        private static bool IsAppOrigin(string address, string origin)
        {
            Uri uri;
            if (!Uri.TryCreate(address, UriKind.Absolute, out uri) || uri.UserInfo.Length != 0) return false;
            Uri site = new Uri(origin);
            if (!string.Equals(uri.GetLeftPart(UriPartial.Authority), site.GetLeftPart(UriPartial.Authority), StringComparison.OrdinalIgnoreCase)) return false;
            string path = site.AbsolutePath.TrimEnd('/');
            return path.Length == 0 || uri.AbsolutePath == path || uri.AbsolutePath.StartsWith(path + "/", StringComparison.Ordinal);
        }

        private static void OpenExternal(string address)
        {
            Uri uri;
            if (!Uri.TryCreate(address, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps || uri.UserInfo.Length != 0) return;
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); } catch { }
        }

        private void RestoreWindow()
        {
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            ShowInTaskbar = true;
            Show();
            Activate();
            webView.Focus();
            SetMemoryMode(false);
            PostWindowState("RODA_FOREGROUND");
        }

        private void SetMemoryMode(bool low)
        {
            try
            {
                CoreWebView2 core = webView.CoreWebView2;
                if (core == null) { lowMemoryMode = low; return; }
                if (memoryModeApplied && lowMemoryMode == low) return;
                core.MemoryUsageTargetLevel = low
                    ? CoreWebView2MemoryUsageTargetLevel.Low
                    : CoreWebView2MemoryUsageTargetLevel.Normal;
                lowMemoryMode = low;
                memoryModeApplied = true;
            }
            catch { }
        }

        private void PostWindowState(string state)
        {
            try { if (webView.CoreWebView2 != null) webView.CoreWebView2.PostWebMessageAsString(state); } catch { }
        }

        private void StartIncomingRingtone()
        {
            try
            {
                StopIncomingRingtone();
                callRingtoneStream = CreateRingtoneWave();
                callRingtone = new SoundPlayer(callRingtoneStream);
                callRingtone.Load();
                callRingtone.PlayLooping();
                callRingtoneTimeout.Start();
            }
            catch { StopIncomingRingtone(); }
        }

        private void StopIncomingRingtone()
        {
            callRingtoneTimeout.Stop();
            try { if (callRingtone != null) callRingtone.Stop(); } catch { }
            try { if (callRingtone != null) callRingtone.Dispose(); } catch { }
            try { if (callRingtoneStream != null) callRingtoneStream.Dispose(); } catch { }
            callRingtone = null;
            callRingtoneStream = null;
        }

        private static MemoryStream CreateRingtoneWave()
        {
            const int sampleRate = 16000;
            const int durationMilliseconds = 2800;
            int sampleCount = sampleRate * durationMilliseconds / 1000;
            MemoryStream stream = new MemoryStream(44 + sampleCount * 2);
            using (BinaryWriter writer = new BinaryWriter(stream, System.Text.Encoding.UTF8, true))
            {
                writer.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
                writer.Write(36 + sampleCount * 2);
                writer.Write(System.Text.Encoding.ASCII.GetBytes("WAVEfmt "));
                writer.Write(16);
                writer.Write((short)1);
                writer.Write((short)1);
                writer.Write(sampleRate);
                writer.Write(sampleRate * 2);
                writer.Write((short)2);
                writer.Write((short)16);
                writer.Write(System.Text.Encoding.ASCII.GetBytes("data"));
                writer.Write(sampleCount * 2);

                double[,] notes = { { 0, 180, 523.25 }, { 220, 180, 659.25 }, { 470, 260, 783.99 }, { 1040, 180, 523.25 }, { 1260, 180, 659.25 }, { 1510, 320, 880.00 } };
                for (int index = 0; index < sampleCount; index++)
                {
                    double milliseconds = index * 1000.0 / sampleRate;
                    double sample = 0;
                    for (int note = 0; note < notes.GetLength(0); note++)
                    {
                        double start = notes[note, 0], length = notes[note, 1], frequency = notes[note, 2];
                        if (milliseconds < start || milliseconds >= start + length) continue;
                        double position = milliseconds - start;
                        double envelope = Math.Min(1, position / 18.0) * Math.Min(1, (length - position) / 35.0);
                        sample = Math.Sin(2 * Math.PI * frequency * position / 1000.0) * envelope * 0.18;
                        break;
                    }
                    writer.Write((short)(sample * short.MaxValue));
                }
            }
            stream.Position = 0;
            return stream;
        }

        private void ExitRoda()
        {
            StopIncomingRingtone();
            allowExit = true;
            Close();
        }

        protected override void OnFormClosing(FormClosingEventArgs args)
        {
            if (!allowExit && args.CloseReason == CloseReason.UserClosing)
            {
                args.Cancel = true;
                ShowInTaskbar = false;
                SetMemoryMode(true);
                PostWindowState("RODA_BACKGROUND");
                Hide();
                if (!trayHintShown)
                {
                    trayHintShown = true;
                    trayIcon.BalloonTipTitle = "DISCÓRDIA continua aberto";
                    trayIcon.BalloonTipText = "Sua chamada continua em segundo plano. Clique duas vezes no ícone da DISCÓRDIA para voltar.";
                    trayIcon.BalloonTipIcon = ToolTipIcon.Info;
                    trayIcon.ShowBalloonTip(8000);
                }
                return;
            }
            base.OnFormClosing(args);
        }

        private void ShowFailure(string message)
        {
            Controls.Clear();
            Label title = new Label
            {
                AutoSize = true,
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 18, FontStyle.Bold),
                Text = AppName
            };
            Label detail = new Label
            {
                AutoSize = true,
                MaximumSize = new Size(520, 0),
                ForeColor = Color.Gainsboro,
                Font = new Font("Segoe UI", 11),
                Text = message
            };
            Button retry = new Button
            {
                AutoSize = true,
                Text = "Tentar novamente",
                Padding = new Padding(12, 5, 12, 5)
            };
            retry.Click += delegate { Application.Restart(); };

            FlowLayoutPanel panel = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                Padding = new Padding(48),
                BackColor = Color.FromArgb(12, 17, 24)
            };
            panel.Controls.Add(title);
            panel.Controls.Add(detail);
            panel.Controls.Add(retry);
            Controls.Add(panel);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                ReleaseRestoreHotKey();
                StopIncomingRingtone();
                callRingtoneTimeout.Dispose();
                trayIcon.Visible = false;
                trayIcon.Dispose();
                webView.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
