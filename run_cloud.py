"""交互式启动。只在当前进程使用所输入的密钥。"""
from getpass import getpass
import os
import runpy
from pathlib import Path

from cloud import SERVICES

if __name__ == "__main__":
    print("只填写你要使用的平台，其他直接按回车。输入不回显，不会写入项目。")
    for provider, (_, variable) in SERVICES.items():
        if not os.getenv(variable):
            value = getpass(provider + " 的 API Key / Token: ").strip()
            if value:
                os.environ[variable] = value
    runpy.run_path(str(Path(__file__).with_name("start.py")), run_name="__main__")
