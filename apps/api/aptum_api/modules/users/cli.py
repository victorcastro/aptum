"""Operator commands. Shell and database access are the authorization; every change is audited.

    uv run python -m aptum_api.modules.users.cli set-password --email you@example.com
    uv run python -m aptum_api.modules.users.cli set-role --email you@example.com --role admin

`set-password` recovers access to an account, or gives a password to one that has none, and signs it
out everywhere. It asks for the password; with no terminal it reads it from the first line of stdin.
It is never an argument: those are visible to other processes and stay in the shell history.

`--role` takes any role name in the `roles` table (system or custom).

In the container: `docker exec -it <container> python -m aptum_api.modules.users.cli ...`.
"""

import argparse
import sys
from getpass import getpass

from aptum_api.common.constants import PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH
from aptum_api.core.exceptions import AptumError
from aptum_api.db.connection import SavedConnectionError
from aptum_api.db.session import DatabaseNotConfiguredError, SessionLocal
from aptum_api.db.url import InvalidDatabaseUrlError
from aptum_api.modules.users.admin_service import UserAdminService


def read_password() -> str:
    if sys.stdin.isatty():
        password = getpass("New password: ")
        if getpass("Repeat it: ") != password:
            raise SystemExit("Error: the passwords do not match")
    else:
        password = sys.stdin.readline().rstrip("\r\n")
    if not PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH:
        raise SystemExit(f"Error: the password must have {PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters")
    return password


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    set_role = commands.add_parser("set-role", help="Set a user's role by email")
    set_role.add_argument("--email", required=True)
    set_role.add_argument("--role", required=True, help="Role name, e.g. admin")
    set_password = commands.add_parser("set-password", help="Set a user's password by email")
    set_password.add_argument("--email", required=True)
    args = parser.parse_args()

    password = read_password() if args.command == "set-password" else ""
    try:
        with SessionLocal() as db:
            service = UserAdminService(db)
            if args.command == "set-role":
                user = service.set_role_by_operator(args.email, args.role)
            else:
                user = service.set_password_by_operator(args.email, password)
            print(f"user_id={user.id} email={user.email} role={user.role_name}")
            if not user.is_active:
                print("This user is inactive and cannot sign in")
    except AptumError as exc:
        raise SystemExit(f"Error: {exc.detail}") from exc
    except (DatabaseNotConfiguredError, InvalidDatabaseUrlError, SavedConnectionError) as exc:
        raise SystemExit(f"Error: {exc}") from None


if __name__ == "__main__":
    main()
