/*
  Purpose:
    Stop and drop the DEV DML attribution Extended Events session.

  When to use:
    Leaving DEV instrumentation, or recreating the session from scratch.

  Does not delete existing .xel files on disk — remove those on the SQL host if needed.
*/
SET NOCOUNT ON;

DECLARE @SessionName SYSNAME = N'HRMS_DEV_DML_Attribution';

IF EXISTS (SELECT 1 FROM sys.server_event_sessions WHERE name = @SessionName)
BEGIN
  DECLARE @Sql NVARCHAR(MAX) =
    N'IF EXISTS (SELECT 1 FROM sys.dm_xe_sessions WHERE name = N''' + @SessionName + N''')
        ALTER EVENT SESSION [' + @SessionName + N'] ON SERVER STATE = STOP;
      DROP EVENT SESSION [' + @SessionName + N'] ON SERVER;';
  EXEC sys.sp_executesql @Sql;
  SELECT N'Dropped session ' + @SessionName AS Result;
END
ELSE
BEGIN
  SELECT N'Session not found: ' + @SessionName AS Result;
END
GO
