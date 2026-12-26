"""模拟 HDC 和本机服务，不连接手机或改变真实转发。"""
import unittest
from pathlib import Path
from unittest.mock import patch

from tools import harmony


class HarmonyTest(unittest.TestCase):
    usb = "phone USB Connected localhost hdc"
    route = "phone tcp:8000 tcp:8000 [Reverse]"

    def setUp(self):
        output = patch("builtins.print")
        output.start()
        self.addCleanup(output.stop)
        mock = patch("tools.harmony.hdc")
        self.hdc = mock.start()
        self.addCleanup(mock.stop)
        web = patch("tools.harmony.httpx.Client")
        self.client = web.start().return_value.__enter__.return_value
        self.addCleanup(web.stop)
        self.client.get.return_value.status_code = 200
        self.client.get.return_value.text = (Path(__file__).resolve().parents[1] / "frontend/index.html").read_text(encoding="utf-8")
        self.client.get.return_value.raise_for_status.return_value.json.return_value = {}

    def test_only_one_authorized_usb(self):
        for rows in ("[Empty]", "phone USB Unauthorized", "phone TCP Connected",
                     self.usb + "\nsecond USB Connected"):
            self.hdc.return_value = rows
            with self.assertRaises(RuntimeError):
                harmony.connect("hdc")
        self.client.get.assert_not_called()

    def test_create_then_check(self):
        self.hdc.side_effect = [self.usb, "", "OK", self.route, "success"]
        harmony.connect("hdc")
        self.assertEqual(self.hdc.call_args_list[2].args[-3:], ("rport", "tcp:8000", "tcp:8000"))
        self.assertEqual(self.hdc.call_args.args[-1], harmony.URL)
        self.hdc.reset_mock()
        self.hdc.side_effect = [self.usb, self.route]
        harmony.connect("hdc", check=True)
        self.assertEqual(self.hdc.call_count, 2)

    def test_leave_other_routes_and_services_alone(self):
        self.hdc.side_effect = [self.usb, "phone tcp:8000 tcp:8010 [Reverse]"]
        with self.assertRaises(RuntimeError):
            harmony.connect("hdc", disconnect=True)
        self.hdc.side_effect = [self.usb, ""]
        self.client.get.return_value.text = "different service"
        with self.assertRaises(RuntimeError):
            harmony.connect("hdc")
        self.assertEqual(self.hdc.call_count, 4)

    def test_remove_only_matching_route(self):
        self.hdc.side_effect = [self.usb, self.route, "OK", ""]
        harmony.connect("hdc", disconnect=True)
        self.assertEqual(self.hdc.call_args_list[2].args[-4:], ("fport", "rm", "tcp:8000", "tcp:8000"))
        self.client.get.assert_not_called()
