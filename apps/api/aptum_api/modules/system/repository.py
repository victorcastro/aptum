from sqlalchemy import text
from sqlalchemy.orm import Session

from aptum_api.modules.system.schemas import DatabaseRead


class SystemRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def read_database(self) -> DatabaseRead:
        """Host, port and name come from the open connection, so the user and password are never read."""
        connection = self.db.connection().connection.driver_connection.info
        row = self.db.execute(text(
            "SELECT current_setting('server_version') AS version, "
            "(SELECT extversion FROM pg_extension WHERE extname = 'vector') AS vector_version, "
            "(SELECT max(version_num) FROM alembic_version) AS migration, "
            "pg_database_size(current_database()) AS size_bytes"
        )).one()
        return DatabaseRead(
            host=connection.host,
            port=connection.port,
            name=connection.dbname,
            postgres_version=row.version.split()[0],
            vector_version=row.vector_version,
            migration=row.migration,
            size_bytes=row.size_bytes,
        )
