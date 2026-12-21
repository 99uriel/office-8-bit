# Office 8-Bit Pocket 1.0.0

Versión para Android 8.0 o posterior con Android System WebView actualizado. Usa las tres ilustraciones de la oficina y las mismas áreas y carriles que los tableros de escritorio. Es una app independiente de NC Operativo y de la instalación de Windows.

## Primer uso

1. Instala el APK firmado en tu teléfono. El inicio y los dos negocios funcionan sin conectar la PC.
2. Pulsa **+** para crear una tarjeta. Elige el negocio, el área, la fecha y la prioridad. En Cartera de LAFRA también hay campos para teléfono, correo y notas. La agenda reúne las tarjetas de ambos negocios.
3. Para acceder a la PC enciende su servidor privado de NC Operativo y conecta el teléfono a la misma red privada o a Tailscale. En **Mi PC** pega su dirección HTTPS, incluido el puerto si lo lleva. También puedes pegar una dirección que termine en `/operativo`.
4. Verifica el nombre o la IP de tu propia PC antes de entrar con tu cuenta de la oficina. Se aceptan IPv4 privadas, direcciones de Tailscale y nombres terminados en `.local` o `.ts.net`. La edición personal de NC ya incluye su certificado público. La dirección debe coincidir con la del certificado del servidor. Si avisa de un error de certificado, revisa la configuración del servidor con quien lo administra.
5. **NC Operativo** abre el sistema de la PC con los permisos de tu cuenta. Para usar la cámara, compartir archivos o descargar informes, elige **Abrir en navegador** e inicia sesión ahí.
6. Con permiso de administración puedes consultar y editar las tarjetas de ambos negocios. En Nancy Couture también aparecen el taller y el resumen del mes. Pulsa **Actualizar desde la PC** en Mi PC para volver a consultar.
7. Una tarjeta local se sube únicamente al elegir **Enviar a la PC** y confirmar. Tras recibir la confirmación se quita la copia local. Si se corta la red, vuelve a consultar antes de reenviar. Si la PC ya tiene el mismo identificador y contenido, la app reconoce la entrega. Si las versiones difieren, conserva la copia local para compararlas.

## Datos y límites

- Cada tarjeta indica su origen. Las tarjetas locales son del dispositivo y siguen visibles después de cerrar sesión. Protege el celular con su bloqueo de pantalla. Desinstalar la app o borrar sus datos elimina las tarjetas locales. Transfiere antes las que quieras conservar.
- Los tableros de la PC requieren conexión. Los cambios sobre tarjetas ya enviadas se comprueban contra los campos que se están modificando para evitar sobrescribir ediciones simultáneas. La app no elimina tarjetas de la PC.
- La app no guarda la contraseña. El servidor gestiona la sesión por cookie. **Cerrar sesión** requiere conexión. Si pierdes la conexión, la opción de desvincular permite retirar la sesión del dispositivo. Las sesiones del navegador son independientes.
- El APK solo pide acceso a internet. La interfaz incluida y NC Operativo se abren en vistas independientes. Solo la interfaz incluida tiene acceso al almacenamiento de tarjetas del dispositivo. Se deshabilitan tráfico HTTP, lectura de archivos, copias automáticas y capturas de pantalla en la app.
- No se incluye contenido real de la oficina ni la firma privada. El servidor, las cuentas y el almacenamiento de la PC permanecen sin cambios.

## Compilar en Windows

Se necesitan PowerShell, JDK 17 en PATH, ANDROID_HOME, plataforma android-36 y Build Tools 36.0.0. Desde la carpeta que contiene `android-pocket` y `web` ejecuta lo siguiente.

```powershell
.\android-pocket\compilar.ps1 -Salida "$env:TEMP\PocketCompilado"
```

Para generar la edición de NC, agrega el argumento `-CertificadoPublico` con la ruta al certificado público de su autoridad, fuera del repositorio. El script acepta un solo certificado de autoridad vigente y lo incorpora en formato DER. Esta edición confía únicamente en la autoridad de NC. Sin ese argumento se genera una versión para certificados reconocidos por Android. El ZIP de código no incluye certificados. Mantén el APK personal y los archivos intermedios fuera de GitHub.

Las ilustraciones se copian de `web` al compilar. La salida incluye el APK firmado y los intermedios de compilación. La primera ejecución crea una firma en `%LOCALAPPDATA%\Office8BitPocket\Firma`. La contraseña se protege con DPAPI para ese usuario de Windows. Conserva la firma original para las actualizaciones y aumenta versionCode antes de publicarlas. Una firma nueva no podrá actualizar la primera instalación.

## Comprobaciones de desarrollo

Usa la copia completa de `99uriel/office-8-bit` con el directorio `android-pocket`. La base de esta versión es `b29f911`. El ZIP de código para compilar contiene el subproyecto y las tres imágenes. Las pruebas de integración requieren además el servidor y las pruebas del repositorio, Python, Playwright, Edge y OpenSSL en PATH.

```powershell
py -B -m unittest discover -s tests -q
py -B tests/smoke_nc_operativo.py
py -B android-pocket/tests/recorrido.py "$env:TEMP\PocketCompilado\Office-8-Bit-Pocket.apk"
$android = Join-Path $env:ANDROID_HOME 'platforms\android-36\android.jar'
$qa = New-Item -ItemType Directory -Force "$env:TEMP\PocketCompilado\pruebas"
javac --release 8 -encoding UTF-8 -classpath $android -d $qa.FullName android-pocket\src\MainActivity.java android-pocket\tests\Direcciones.java
java -cp "$($qa.FullName);$android" mx.office8bit.pocket.Direcciones
```

El recorrido carga los recursos del APK en Edge con tamaños de celular, simula el puente Android y usa una oficina desechable con dos cuentas ficticias. Solo el navegador de prueba reconoce el certificado temporal generado para el ensayo HTTPS. Queda pendiente instalar en un Android físico y comprobar el almacenamiento nativo, la navegación, el teclado y el acceso por la red privada de la casa.
