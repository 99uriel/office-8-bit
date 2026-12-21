package mx.office8bit.pocket;

// Se ejecuta en el JDK con android.jar en la ruta de clases. No requiere un dispositivo.
public class Direcciones {
  public static void main(String[] args) {
    String[][] accepted = {
      {"https://192.168.1.20:8443/operativo", "https://192.168.1.20:8443"},
      {"https://10.0.0.2:443/", "https://10.0.0.2"},
      {"https://100.100.100.101:9200/operativo/pedidos", "https://100.100.100.101:9200"},
      {"https://pc.ejemplo.ts.net/", "https://pc.ejemplo.ts.net"},
      {"https://oficina.local", "https://oficina.local"},
      {"https://172.31.255.254/", "https://172.31.255.254"}
    };
    for (String[] pair : accepted) {
      if (!pair[1].equals(MainActivity.privateOrigin(pair[0]))) throw new AssertionError(pair[0]);
    }
    String[] denied = {"http://192.168.0.2", "https://office.invalid", "https://10.1.0.0@ejemplo.local",
      "https://192.168.12.1:99999", "https://192.168.0.1.ejemplo.com", "https://100.128.0.1",
      "https://172.32.4.2", "https://192.168.1.999", "https://10.0.0.3/a", "https://10.0.0.1?x=1",
      "https://127.0.0.1", "javascript:alert(1)", "file:///etc", "https://192.168.0.2:0",
      "https://pc.ejemplo.ts.net.ejemplo.com", "https://10.0.0.3#test", "https://010.0.0.1"};
    for (String url : denied) {
      if (MainActivity.privateOrigin(url) != null) throw new AssertionError(url);
    }
    System.out.println("OK: " + (accepted.length + denied.length) + " pruebas de direcciones privadas.");
  }
}
