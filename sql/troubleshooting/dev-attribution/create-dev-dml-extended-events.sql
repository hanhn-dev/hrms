/*
  Purpose:
    Create and start a DEV Extended Events session that persists DML-ish
    batches with client_hostname, client_app_name, and sql_text so you can
    attribute mystery updates after the fact when everyone shares one SQL login.

  When to use:
    Once on the DEV SQL instance (IN-SVR-DBDEVHRM or your local DEV). Leave it
    running. Investigate later with query-dev-dml-extended-events.sql.

  Inputs:
    @DatabaseName — HRMS database on this instance (DEV often uses HRM-CL-Prod)
    @XeDirectory  — folder ON THE SQL SERVER HOST for .xel files (must exist)
    @SessionName  — EE session name

  Safety:
    DEV only. Creates a server event session + files; does not ALTER business tables.
    Needs ALTER ANY EVENT SESSION. File target can grow — max 10 x 64 MB files by default.
*/
SET NOCOUNT ON;

DECLARE @DatabaseName SYSNAME = N'HRM-CL-Prod'; -- change if your DEV DB name differs
DECLARE @XeDirectory NVARCHAR(4000) = N'D:\XE\HRMS-DEV-DML'; -- create on SQL host first
DECLARE @SessionName SYSNAME = N'HRMS_DEV_DML_Attribution';
DECLARE @DatabaseId INT = DB_ID(@DatabaseName);

IF @DatabaseId IS NULL
BEGIN
  RAISERROR(N'Database [%s] was not found on this instance. Set @DatabaseName.', 16, 1, @DatabaseName);
  RETURN;
END;

IF EXISTS (SELECT 1 FROM sys.server_event_sessions WHERE name = @SessionName)
BEGIN
  DECLARE @DropSql NVARCHAR(MAX) =
    N'IF EXISTS (SELECT 1 FROM sys.dm_xe_sessions WHERE name = N''' + @SessionName + N''')
        ALTER EVENT SESSION [' + @SessionName + N'] ON SERVER STATE = STOP;
      DROP EVENT SESSION [' + @SessionName + N'] ON SERVER;';
  EXEC sys.sp_executesql @DropSql;
END;

DECLARE @CreateSql NVARCHAR(MAX) = N'
CREATE EVENT SESSION [' + @SessionName + N'] ON SERVER
ADD EVENT sqlserver.sql_batch_completed(
  ACTION(
    sqlserver.client_app_name,
    sqlserver.client_hostname,
    sqlserver.client_connection_id,
    sqlserver.username,
    sqlserver.database_name,
    sqlserver.sql_text,
    sqlserver.session_id
  )
  WHERE
    [sqlserver].[database_id] = ' + CONVERT(NVARCHAR(11), @DatabaseId) + N'
    AND (
      [sqlserver].[like_i_sql_unicode_string]([sqlserver].[sql_text], N''%INSERT %'')
      OR [sqlserver].[like_i_sql_unicode_string]([sqlserver].[sql_text], N''%UPDATE %'')
      OR [sqlserver].[like_i_sql_unicode_string]([sqlserver].[sql_text], N''%DELETE %'')
      OR [sqlserver].[like_i_sql_unicode_string]([sqlserver].[sql_text], N''%MERGE %'')
    )
),
ADD EVENT sqlserver.rpc_completed(
  ACTION(
    sqlserver.client_app_name,
    sqlserver.client_hostname,
    sqlserver.client_connection_id,
    sqlserver.username,
    sqlserver.database_name,
    sqlserver.sql_text,
    sqlserver.session_id
  )
  WHERE
    [sqlserver].[database_id] = ' + CONVERT(NVARCHAR(11), @DatabaseId) + N'
)
ADD TARGET package0.event_file(
  SET filename = N''' + @XeDirectory + N'\HRMS_DEV_DML_Attribution.xel'',
      max_file_size = 64,
      max_rollover_files = 10
)
WITH (
  MAX_MEMORY = 16 MB,
  EVENT_RETENTION_MODE = ALLOW_SINGLE_EVENT_LOSS,
  MAX_DISPATCH_LATENCY = 30 SECONDS,
  STARTUP_STATE = ON
);';

EXEC sys.sp_executesql @CreateSql;

DECLARE @StartSql NVARCHAR(MAX) =
  N'ALTER EVENT SESSION [' + @SessionName + N'] ON SERVER STATE = START;';
EXEC sys.sp_executesql @StartSql;

SELECT
  s.name AS SessionName,
  s.startup_state,
  xs.create_time,
  xs.total_buffer_size
FROM sys.server_event_sessions AS s
LEFT JOIN sys.dm_xe_sessions AS xs
  ON xs.name = s.name
WHERE s.name = @SessionName;
GO
