"""How the operator command reads the password. Its effect is tested in test_user_admin and test_setup_db."""

import io
import subprocess
import sys

import pytest

from aptum_api.db import seed_demo
from aptum_api.modules.users import cli


class Terminal(io.StringIO):
    def isatty(self) -> bool:
        return True


def test_the_password_comes_from_the_first_line_of_stdin(monkeypatch):
    monkeypatch.setattr(sys, "stdin", io.StringIO(" spaces are kept \nignored\n"))
    assert cli.read_password() == " spaces are kept "


def test_a_terminal_is_asked_twice(monkeypatch):
    monkeypatch.setattr(sys, "stdin", Terminal())
    answers = iter(["a long password", "a long passwort"])
    monkeypatch.setattr(cli, "getpass", lambda prompt: next(answers))
    with pytest.raises(SystemExit, match="do not match"):
        cli.read_password()


@pytest.mark.parametrize("password", ["", "x" * 7, "x" * 129])
def test_the_length_is_checked(monkeypatch, password):
    monkeypatch.setattr(sys, "stdin", io.StringIO(password))
    with pytest.raises(SystemExit, match="8 to 128"):
        cli.read_password()


def test_there_is_no_password_argument():
    command = [sys.executable, "-m", "aptum_api.modules.users.cli", "set-password", "--email", "a@example.com", "--password", "x"]
    result = subprocess.run(command, capture_output=True, text=True, check=False)
    assert result.returncode == 2 and "unrecognized arguments" in result.stderr


def test_the_command_explains_a_missing_database(not_installed, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["cli", "set-role", "--email", "a@example.com", "--role", "admin"])
    with pytest.raises(SystemExit, match="No database configured"):
        cli.main()


@pytest.mark.parametrize("environment", ["production", " Production "])
def test_the_developer_seeder_refuses_production(not_installed, monkeypatch, environment):
    not_installed(ENVIRONMENT=environment)
    monkeypatch.setattr(sys, "argv", ["seed_demo"])
    with pytest.raises(SystemExit, match="production"):
        seed_demo.main()
