"""通过 HDC 让一台已授权的鸿蒙手机访问电脑上的食光。"""
import argparse
import shutil
import subprocess
import sys

import httpx

URL = "http://127.0.0.1:8000/"
PORT = "tcp:8000"


def hdc(*args):
    result = subprocess.run(args, capture_output=True, text=True, errors="replace", timeout=12)
    if result.returncode:
        raise RuntimeError("HDC 执行失败，请检查 USB 调试授权，或重新插拔数据线。")
    return result.stdout.strip()


def device(tool):
    rows = [line.split() for line in hdc(tool, "list", "targets", "-v").splitlines()]
    phones = [row[0] for row in rows if row[1:3] == ["USB", "Connected"]]
    if len(phones) != 1:
        raise RuntimeError("请只连接一台鸿蒙测试手机，用数据线连接，解锁并允许这台电脑 USB 调试。")
    return phones[0]


def connected(tool, key):
    for line in hdc(tool, "-t", key, "fport", "ls").splitlines():
        row = line.split()
        if row == [key, PORT, PORT, "[Reverse]"]:
            return True
        if row[:2] == [key, PORT]:
            raise RuntimeError("8000 端口已有其他转发，已保留原配置。请先检查 hdc fport ls。")
    return False


def connect(tool, *, disconnect=False, check=False):
    key = device(tool)
    target = (tool, "-t", key)
    active = connected(tool, key)
    if disconnect:
        if active:
            output = hdc(*target, "fport", "rm", PORT, PORT)
            if "fail" in output.lower() or connected(tool, key):
                raise RuntimeError("未能移除转发，请断开 USB 数据线。")
        print("食光 USB 转发已断开，电脑端仍可使用。")
        return

    with httpx.Client(trust_env=False, timeout=5) as client:
        home = client.get(URL)
        if home.status_code != 200 or '<meta name="application-name" content="食光">' not in home.text:
            raise RuntimeError("电脑的 8000 端口没有运行食光。请先检查启动窗口。")
        status = client.get(URL + "api/status").raise_for_status().json()
    if not active and not check:
        hdc(*target, "rport", PORT, PORT)
        active = connected(tool, key)
    if not active:
        raise RuntimeError("未检测到食光 USB 转发。请检查手机授权和端口，再运行连接命令。")
    print("USB 转发正常。手机浏览器地址", URL)
    print("本机模型", "在线" if status.get("model") else "未就绪",
          "· 中文语音", "已安装" if status.get("voice") else "未安装")
    if not check:
        result = hdc(*target, "shell", "aa", "start", "-A", "ohos.want.action.viewData", "-U", URL)
        if "success" not in result.lower():
            print("请在手机浏览器中手动输入上面的完整地址。")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hdc", default=shutil.which("hdc"), help="指定 HDC 工具完整路径")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--disconnect", action="store_true", help="移除食光的 USB 转发")
    mode.add_argument("--check", action="store_true", help="仅检查，不创建转发或打开页面")
    args = parser.parse_args()
    if not args.hdc:
        sys.exit("找不到 HDC。请安装 HarmonyOS SDK，或用 --hdc 指定 hdc.exe 路径。")
    try:
        connect(args.hdc, disconnect=args.disconnect, check=args.check)
    except httpx.HTTPError:
        sys.exit("食光服务没有响应。请先启动电脑版，稍等几秒再试。")
    except (OSError, subprocess.TimeoutExpired, RuntimeError, ValueError) as error:
        sys.exit(str(error))
