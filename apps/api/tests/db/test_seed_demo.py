import sys

import pytest

from aptum_api.db import seed_demo


@pytest.mark.parametrize("environment", ["production", " Production "])
def test_the_developer_seeder_refuses_production(not_installed, monkeypatch, environment):
    not_installed(ENVIRONMENT=environment)
    monkeypatch.setattr(sys, "argv", ["seed_demo"])
    with pytest.raises(SystemExit, match="production"):
        seed_demo.main()
