from getpass import getpass
from backend.db import database, password

pw = getpass("新管理员密码（至少 10 字符）：")
if not 10 <= len(pw) <= 256 or pw != getpass("再次输入："):
    raise SystemExit("长度不符或两次输入不同")
with database(True) as c:
    if not c.execute("update config set value=? where key='password'", (password(pw),)).rowcount:
        raise SystemExit("请从工作台初始化管理员")
    c.execute("delete from sessions")
    c.execute("delete from config where key='auth_failures'")
print("密码已重置，现有会话已失效。")
