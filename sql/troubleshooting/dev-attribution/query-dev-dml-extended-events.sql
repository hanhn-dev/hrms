/*
  Purpose:
    After-the-fact lookup: which client_hostname / client_app_name ran DML
    against a table in a time window (shared SQL login does not identify people).

  When to use:
    You found bad DEV data and need to contact whoever changed it.

  Inputs:
    @XeFilePattern — path pattern to EE files on the SQL host (must be readable here)
    @FromUtc / @ToUtc — investigation window (UTC)
    @TableName — fragment to match in sql_text (e.g. TCustomerSettings)

  Read-only against EE files. Does not modify data.
*/
SET NOCOUNT ON;

DECLARE @XeFilePattern NVARCHAR(4000) = N'D:\XE\HRMS-DEV-DML\HRMS_DEV_DML_Attribution*.xel';
DECLARE @FromUtc DATETIME2(3) = DATEADD(HOUR, -24, SYSUTCDATETIME()); -- set me
DECLARE @ToUtc DATETIME2(3) = SYSUTCDATETIME(); -- set me
DECLARE @TableName NVARCHAR(256) = N'TCustomerSettings'; -- set me (object name fragment)

;WITH RawEvents AS (
  SELECT
    CAST(event_data AS XML) AS EventXml
  FROM sys.fn_xe_file_target_read_file(@XeFilePattern, NULL, NULL, NULL)
)
SELECT
  EventXml.value(N'(event/@timestamp)[1]', N'DATETIME2(3)') AS EventAtUtc,
  EventXml.value(N'(event/action[@name="client_hostname"]/value)[1]', N'NVARCHAR(128)') AS ClientHostname,
  EventXml.value(N'(event/action[@name="client_app_name"]/value)[1]', N'NVARCHAR(256)') AS ClientAppName,
  EventXml.value(N'(event/action[@name="client_connection_id"]/value)[1]', N'NVARCHAR(64)') AS ClientConnectionId,
  EventXml.value(N'(event/action[@name="username"]/value)[1]', N'NVARCHAR(128)') AS SqlLogin,
  EventXml.value(N'(event/action[@name="database_name"]/value)[1]', N'NVARCHAR(128)') AS DatabaseName,
  EventXml.value(N'(event/action[@name="session_id"]/value)[1]', N'INT') AS SessionId,
  EventXml.value(N'(event/action[@name="sql_text"]/value)[1]', N'NVARCHAR(MAX)') AS SqlText
FROM RawEvents
WHERE EventXml.value(N'(event/@timestamp)[1]', N'DATETIME2(3)') >= @FromUtc
  AND EventXml.value(N'(event/@timestamp)[1]', N'DATETIME2(3)') <= @ToUtc
  AND (
    @TableName IS NULL
    OR @TableName = N''
    OR EventXml.value(N'(event/action[@name="sql_text"]/value)[1]', N'NVARCHAR(MAX)') LIKE N'%' + @TableName + N'%'
  )
ORDER BY EventAtUtc DESC;

/*
  Optional — live sessions only (writer must still be connected):

SELECT
  session_id,
  login_name,
  host_name,
  program_name,
  client_interface_name,
  login_time,
  last_request_start_time
FROM sys.dm_exec_sessions
WHERE is_user_process = 1
ORDER BY last_request_start_time DESC;
*/
GO
