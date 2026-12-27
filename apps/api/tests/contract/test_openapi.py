import json

from aptum_api.main import app
from aptum_api.openapi import main


def test_the_export_prints_the_schema_of_the_api(capsys):
    main()
    assert json.loads(capsys.readouterr().out) == json.loads(json.dumps(app.openapi()))
