"""从交互输入或指定的本机文本读取云平台配置。不会写入磁盘。"""
import argparse
from getpass import getpass
import os
from pathlib import Path
import re
import runpy

from cloud import SERVICES


def configure(path):
    labels = {"智谱": "智谱", "zhipu": "智谱", "agnes": "Agnes", "魔搭": "魔搭",
              "魔塔": "魔搭", "魔搭社区": "魔搭", "魔塔社区": "魔搭", "modelscope": "魔搭"}
    provider = None
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        section = re.fullmatch(r"([a-zA-Z\u4e00-\u9fff]+)\s*[:：]?", line)
        if section:
            provider = labels.get(section[1].lower())
            continue
        match = re.fullmatch(r"(?:密钥|api[ _-]?key|(?:api[ _-]?|access[ _-]?)?token|访问令牌|令牌)\s*[:：=]\s*([a-zA-Z0-9_.+=/-]+)", line, re.I)
        if provider and match:
            os.environ[SERVICES[provider][1]] = match[1]
            provider = None


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, help="仓库外的本机 UTF-8 配置文本")
    args = parser.parse_args()
    if args.config:
        configure(args.config)
    else:
        print("只填写你要使用的平台，其他直接按回车。输入不回显，不会写入项目。")
        for provider, (_, variable) in SERVICES.items():
            if not os.getenv(variable):
                value = getpass(provider + " 的 API Key / Token: ").strip()
                if value:
                    os.environ[variable] = value
    print("已读取的平台", [p for p, (_, name) in SERVICES.items() if os.getenv(name)], flush=True)
    runpy.run_path(str(Path(__file__).with_name("start.py")), run_name="__main__")
