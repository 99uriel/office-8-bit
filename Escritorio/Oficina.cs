using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class OficinaNancyCouture : Form
{
    private readonly WebView2 webView;
    private readonly PantallaCarga estado;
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
        Text = "Office 8-Bit";
        // El mismo ícono del exe (los dos locales encendidos de la pantalla de carga) en la barra de título.
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        MinimumSize = new Size(640, 480);
        AutoScaleMode = AutoScaleMode.Dpi;

        webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(247, 243, 235)
        };
        estado = new PantallaCarga { Dock = DockStyle.Fill };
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
            // El navegador de la ventana se prepara mientras se busca (o se arranca) el servidor.
            var navegador = PrepararNavegador(datosWeb);

            // Si el servidor del celular está encendido, la oficina usa ese mismo proceso.
            Uri mapa = await OficinaCompartida();
            if (IsDisposed) return;
            if (mapa == null)
            {
                servidor = IniciarServidor(proyecto);
                servidor.BeginErrorReadLine();
                var direccion = servidor.StandardOutput.ReadLineAsync();
                if (await Task.WhenAny(direccion, Task.Delay(10000)) != direccion)
                {
                    throw new TimeoutException("El servidor local tardó demasiado en arrancar.");
                }
                if (IsDisposed) return;

                if (!Uri.TryCreate(await direccion, UriKind.Absolute, out mapa) ||
                    mapa.Scheme != "http" || mapa.Host != "127.0.0.1")
                {
                    throw new InvalidOperationException("El servidor local no devolvió la dirección del mapa.");
                }
            }

            await navegador;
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
                    estado.MostrarError("No se pudo cargar el mapa. Cierra la oficina e inténtalo de nuevo.");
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

    private async Task PrepararNavegador(string datosWeb)
    {
        var entorno = await CoreWebView2Environment.CreateAsync(null, datosWeb);
        if (IsDisposed) return;
        await webView.EnsureCoreWebView2Async(entorno);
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
            // Bandeja de mensajes de la página en Meta Business Suite (Recepción · Clientas).
            case "business.facebook.com":
                return destino.AbsolutePath == "/latest/inbox" ||
                    destino.AbsolutePath.StartsWith("/latest/inbox/", StringComparison.Ordinal);
            case "www.google.com":
                return destino.AbsolutePath == "/maps" ||
                    destino.AbsolutePath.StartsWith("/maps/", StringComparison.Ordinal);
            case "wa.me":
                return System.Text.RegularExpressions.Regex.IsMatch(destino.AbsolutePath, @"^/52[0-9]{10}$");
            default:
                return false;
        }
    }

    private static readonly Uri OficinaFija = new Uri("http://127.0.0.1:8080/");

    // El servidor del celular también atiende 127.0.0.1:8080; se reconoce por el manifiesto de NC Operativo.
    private static async Task<Uri> OficinaCompartida()
    {
        try
        {
            var peticion = (HttpWebRequest)WebRequest.Create(new Uri(OficinaFija, "operativo/manifest.webmanifest"));
            peticion.Proxy = null;
            // El plazo de 3 s cubre la respuesta completa, no solo su inicio.
            var manifiesto = LeerManifiesto(peticion);
            if (await Task.WhenAny(manifiesto, Task.Delay(3000)) != manifiesto)
            {
                peticion.Abort();
                return null;
            }
            return (await manifiesto).Contains("Nancy Couture") ? OficinaFija : null;
        }
        catch (WebException)
        {
            return null;
        }
        catch (IOException)
        {
            return null;
        }
    }

    private static async Task<string> LeerManifiesto(HttpWebRequest peticion)
    {
        using (var contestacion = (HttpWebResponse)await peticion.GetResponseAsync())
        using (var lector = new StreamReader(contestacion.GetResponseStream()))
        {
            return await lector.ReadToEndAsync();
        }
    }

    private static Process IniciarServidor(string proyecto)
    {
        // En Windows 11 «python.exe» puede ser el atajo de la Microsoft Store: primero la instalación de Python.
        var instalado = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Python", "bin", "python.exe");
        var configuracion = new ProcessStartInfo
        {
            FileName = File.Exists(instalado) ? instalado : "python.exe",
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

// Calle con tres locales: las ventanas se encienden mientras arranca la oficina.
internal sealed class PantallaCarga : Control
{
    private static readonly Color Fondo = Color.FromArgb(43, 32, 27);
    private static readonly Color Muro = Color.FromArgb(74, 56, 47);
    private static readonly Color Dorado = Color.FromArgb(197, 172, 129);
    private static readonly Color Luz = Color.FromArgb(250, 199, 117);
    private static readonly Color Marfil = Color.FromArgb(247, 243, 235);
    private readonly Timer reloj = new Timer { Interval = 200 };
    private string error;
    private int paso;

    public PantallaCarga()
    {
        DoubleBuffered = true;
        ResizeRedraw = true;
        BackColor = Fondo;
        AccessibleName = "Abriendo la oficina. Una oficina virtual para negocios reales";
        reloj.Tick += (control, evento) => { paso = (paso + 1) % 12; Invalidate(); };
        // Respeta a quien apagó las animaciones de Windows: las ventanas quedan encendidas.
        if (SystemInformation.UIEffectsEnabled) reloj.Start();
        else paso = 11;
    }

    public void MostrarError(string mensaje)
    {
        error = mensaje;
        AccessibleName = mensaje;
        reloj.Stop();
        Invalidate();
    }

    protected override void OnVisibleChanged(EventArgs evento)
    {
        base.OnVisibleChanged(evento);
        if (!Visible) reloj.Stop();
    }

    protected override void Dispose(bool liberar)
    {
        if (liberar) reloj.Dispose();
        base.Dispose(liberar);
    }

    protected override void OnPaint(PaintEventArgs evento)
    {
        base.OnPaint(evento);
        var g = evento.Graphics;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        using (var centrado = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
        using (var texto = new Font("Segoe UI", 12))
        using (var claro = new SolidBrush(Marfil))
        {
            if (error != null)
            {
                g.DrawString(error, texto, claro, ClientRectangle, centrado);
                return;
            }

            // Se dibuja a 96 ppp sobre un lienzo de 320 x 218 y se escala a la pantalla.
            var escala = g.DpiX / 96f * 1.4f;
            g.TranslateTransform((ClientSize.Width - 320 * escala) / 2, (ClientSize.Height - 218 * escala) / 2);
            g.ScaleTransform(escala, escala);

            using (var logo = new Font("Consolas", 28, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var oro = new SolidBrush(Dorado))
            using (var oscuro = new SolidBrush(Fondo))
            using (var lema = new Font("Segoe UI", 13, GraphicsUnit.Pixel))
            {
                g.DrawString("OFFICE", logo, claro, new RectangleF(36, 10, 140, 40), centrado);
                g.FillRectangle(oro, 161, 12, 100, 36);
                g.DrawString("8-BIT", logo, oscuro, new RectangleF(161, 12, 100, 38), centrado);
                g.DrawString("Una oficina virtual para negocios reales", lema, oro, new RectangleF(0, 194, 320, 22), centrado);

                Local(g, 61, 50, 1, 0);
                Local(g, 131, 72, 2, 2);
                Local(g, 201, 56, 1, 6);
                g.FillRectangle(oro, 47, 180, 226, 4);
            }
        }
    }

    private void Local(Graphics g, int x, int alto, int filas, int primera)
    {
        var y = 180 - alto;
        using (var muro = new SolidBrush(Muro))
        using (var techo = new SolidBrush(Dorado))
        {
            g.FillRectangle(muro, x, y, 58, alto);
            g.FillRectangle(techo, x, y, 58, 6);
        }
        for (var i = 0; i < filas * 2; i++)
        {
            using (var ventana = new SolidBrush(paso >= primera + i ? Luz : Color.FromArgb(40, Luz)))
            {
                g.FillRectangle(ventana, x + 8 + i % 2 * 24, y + 14 + i / 2 * 20, 18, 12);
            }
        }
    }
}
