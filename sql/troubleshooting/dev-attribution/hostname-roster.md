# DEV hostname → person roster

SSMS / Azure Data Studio send the client PC name as `client_hostname` in Extended Events. With a shared SQL login, that hostname is how you find who to contact.

Fill this in for your team (or copy to a wiki). Hostnames are usually unique per laptop.

| Client hostname | Person | Notes |
|-----------------|--------|-------|
| _example-LAPTOP-HN_ | _Hanh_ | _replace with real entries_ |
| | | |
| | | |

## How to learn your own hostname

On your Windows PC (PowerShell or cmd):

```bat
hostname
```

Or in SSMS connected to DEV:

```sql
SELECT HOST_NAME() AS ClientHostname, APP_NAME() AS ClientAppName;
```

Add your row to the table above and tell the team when it changes (new laptop).
