import ipaddress
import unittest

from server import private_address


class DireccionPrivadaTest(unittest.TestCase):
    def test_acepta_casa_pc_y_tailscale(self):
        for ip in ("192.168.1.21", "10.0.0.5", "127.0.0.1", "100.109.252.43", "100.64.0.1", "100.127.255.254"):
            self.assertTrue(private_address(ipaddress.IPv4Address(ip)), ip)

    def test_rechaza_internet_y_especiales(self):
        for ip in ("8.8.8.8", "100.63.255.255", "100.128.0.1", "0.0.0.0", "224.0.0.1"):
            self.assertFalse(private_address(ipaddress.IPv4Address(ip)), ip)


if __name__ == "__main__":
    unittest.main()
