from aptum_api.modules.setup.code import setup_code

INSTALL = {
    "installation_name": "Acme",
    "admin": {"first_name": "Ana", "last_name": "Torres", "email": "ana@example.com", "password": "a long password"},
    "install_demo": False,
    "multi_accounts": False,
}


def code() -> dict[str, str]:
    return {"X-Aptum-Setup-Code": setup_code()}
