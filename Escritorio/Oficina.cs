using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class OficinaNancyCouture : Form
{
    private readonly WebView2 webView;
    private readonly Label estado;
    private Process servidor;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var oficina = new OficinaNancyCouture())
        {
            Application.Run(oficina);
        }
    }

    private OficinaNancyCouture()
    {
        Text = "Nancy Couture | Oficina virtual";
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        MinimumSize = new Size(640, 480);
        AutoScaleMode = AutoScaleMode.Dpi;

        webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(247, 243, 235)
        };
        estado = new Label
        {
            Dock = DockStyle.Fill,
            Text = "Abriendo el mapa de negocios…",
            TextAlign = ContentAlignment.MiddleCenter,
            Font = new Font("Segoe UI", 14),
            BackColor = webView.DefaultBackgroundColor,
            ForeColor = Color.FromArgb(57, 43, 36)
        };
        Controls.Add(webView);
        Controls.Add(estado);
        estado.BringToFront();
        Shown += AbrirMapa;
    }

    private async void AbrirMapa(object sender, EventArgs evento)
    {
        try
        {
            var proyecto = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".."));
            if (!File.Exists(Path.Combine(proyecto, "server.py")))
            {
                throw new FileNotFoundException("No se encontró server.py junto a la carpeta Escritorio.");
            }

            var datosWeb = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Nancy Couture", "WebView2"
            );
            var entorno = await CoreWebView2Environment.CreateAsync(null, datosWeb);
            if (IsDisposed) return;

            servidor = IniciarServidor(proyecto);
            servidor.BeginErrorReadLine();
            var direccion = servidor.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(direccion, Task.Delay(10000)) != direccion)
            {
                throw new TimeoutException("El servidor local tardó demasiado en arrancar.");
            }
            if (IsDisposed) return;

            Uri mapa;
            if (!Uri.TryCreate(await direccion, UriKind.Absolute, out mapa) ||
                mapa.Scheme != "http" || mapa.Host != "127.0.0.1")
            {
                throw new InvalidOperationException("El servidor local no devolvió la dirección del mapa.");
            }

            await webView.EnsureCoreWebView2Async(entorno);
            if (IsDisposed) return;
            webView.CoreWebView2.NavigationStarting += (control, navegacion) =>
            {
                Uri destino;
                navegacion.Cancel = !Uri.TryCreate(navegacion.Uri, UriKind.Absolute, out destino) ||
                    destino.Scheme != mapa.Scheme || destino.Host != mapa.Host ||
                    destino.Port != mapa.Port || destino.UserInfo.Length != 0;
            };
            webView.CoreWebView2.NewWindowRequested += AbrirEnNavegador;
            webView.NavigationCompleted += (control, navegacion) =>
            {
                if (navegacion.IsSuccess)
                {
                    estado.Hide();
                    webView.Focus();
                }
                else
                {
                    estado.Text = "No se pudo cargar el mapa. Cierra la oficina e inténtalo de nuevo.";
                }
            };
            webView.Source = mapa;
        }
        catch (Exception error)
        {
            if (IsDisposed) return;
            MessageBox.Show(this, error.Message, "No se pudo abrir la oficina",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void AbrirEnNavegador(object sender, CoreWebView2NewWindowRequestedEventArgs evento)
    {
        evento.Handled = true;
        Uri destino;
        if (!evento.IsUserInitiated || !Uri.TryCreate(evento.Uri, UriKind.Absolute, out destino) ||
            !EsEnlaceExternoPermitido(destino))
        {
            return;
        }

        try
        {
            var navegador = Process.Start(new ProcessStartInfo(destino.AbsoluteUri) { UseShellExecute = true });
            if (navegador != null) navegador.Dispose();
        }
        catch (Win32Exception)
        {
            MessageBox.Show(this, "Windows no pudo abrir el enlace en el navegador predeterminado.",
                "No se pudo abrir el enlace", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private static bool EsEnlaceExternoPermitido(Uri destino)
    {
        if (destino.Scheme != "https" || !destino.IsDefaultPort || destino.UserInfo.Length != 0)
        {
            return false;
        }

        switch (destino.Host)
        {
            case "facebook.com":
            case "www.facebook.com":
            case "m.facebook.com":
            case "maps.google.com":
                return true;
            case "www.google.com":
                return destino.AbsolutePath == "/maps" ||
                    destino.AbsolutePath.StartsWith("/maps/", StringComparison.Ordinal);
            case "wa.me":
                return System.Text.RegularExpressions.Regex.IsMatch(destino.AbsolutePath, @"^/52[0-9]{10}$");
            default:
                return false;
        }
    }

    private static Process IniciarServidor(string proyecto)
    {
        var configuracion = new ProcessStartInfo
        {
            FileName = "python.exe",
            Arguments = "-u -B server.py --desktop",
            WorkingDirectory = proyecto,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        try
        {
            return Process.Start(configuracion);
        }
        catch (Win32Exception)
        {
            configuracion.FileName = "py.exe";
            configuracion.Arguments = "-3 " + configuracion.Arguments;
            try
            {
                return Process.Start(configuracion);
            }
            catch (Win32Exception error)
            {
                throw new InvalidOperationException("Instala Python 3 o agrégalo a PATH para abrir la oficina.", error);
            }
        }
    }

    protected override void OnFormClosed(FormClosedEventArgs evento)
    {
        base.OnFormClosed(evento);
        if (servidor == null) return;
        using (servidor)
        {
            // El EOF solicita un cierre ordenado, incluidas las escrituras en curso.
            try
            {
                servidor.StandardInput.Close();
            }
            catch (IOException)
            {
                // La entrada puede haberse cerrado mientras termina Python.
            }
            if (!servidor.WaitForExit(12000))
            {
                ForzarCierreServidor(servidor);
            }
        }
    }

    private static void ForzarCierreServidor(Process proceso)
    {
        if (proceso.HasExited) return;
        try
        {
            // El lanzador de Python puede tener el servidor en un proceso hijo.
            using (var terminador = Process.Start(new ProcessStartInfo
            {
                FileName = Path.Combine(Environment.SystemDirectory, "taskkill.exe"),
                Arguments = "/PID " + proceso.Id + " /T /F",
                UseShellExecute = false,
                CreateNoWindow = true,
            }))
            {
                if (terminador != null) terminador.WaitForExit(5000);
            }
        }
        catch (Win32Exception)
        {
            // Si falla taskkill, todavía se puede terminar el proceso directo.
        }
        if (proceso.HasExited) return;

        try
        {
            proceso.Kill();
        }
        catch (InvalidOperationException)
        {
            if (!proceso.HasExited) throw;
        }
        proceso.WaitForExit(3000);
    }
}
