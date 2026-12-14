import type { HrmsDb } from "../../shared/client";
import { SEPARATION_CHILD_CAP } from "./status";

export type DeactivationBlocker = {
  requestType: string;
  employeeName: string | null;
};

type BlockerRow = {
  RequestType: string | null;
  EmployeeName: string | null;
};

function mapBlockers(rows: BlockerRow[]): DeactivationBlocker[] {
  return rows.map((row) => ({
    requestType: row.RequestType?.trim() || "Pending",
    employeeName: row.EmployeeName?.trim() || null,
  }));
}

export async function listDeactivationBlockers(
  db: HrmsDb,
  employeeId: number,
): Promise<DeactivationBlocker[]> {
  if (!Number.isInteger(employeeId) || employeeId <= 0) {
    return [];
  }

  const assets = await db.$queryRaw<BlockerRow[]>`
    SELECT TOP (${SEPARATION_CHILD_CAP})
        'AssetAllocation' AS RequestType,
        LTRIM(RTRIM(CONCAT_WS(' ', Employee.FName, Employee.MiddleName, Employee.LName))) AS EmployeeName
    FROM dbo.tEmployeeAssets AS Asset
    INNER JOIN dbo.TEmployee AS Employee
        ON Employee.EmployeeId = Asset.EmployeeId
    WHERE Asset.EmployeeId = ${employeeId}
        AND Asset.RegisterAssetId IS NOT NULL
  `;

  const pending = await db.$queryRaw<BlockerRow[]>`
    SELECT TOP (${SEPARATION_CHILD_CAP}) RequestType, EmployeeName
    FROM (
        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName))) AS EmployeeName
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TEmployeeFNFMaster AS Fnf
            ON Workflow.RequestTransid = Fnf.FNFId
            AND Fnf.FNFStatus = 'Pending'
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Fnf.EmployeeID
        WHERE (Workflow.ManagerId = ${employeeId} OR Fnf.EmployeeID = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'EmployeeF&F'

        UNION ALL

        SELECT 'Reporting Manager',
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TORGChart AS Chart
        INNER JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Chart.EmployeeID
        WHERE Chart.ReportsTo = ${employeeId}
            AND Subject.IsActive = 'Y'

        UNION ALL

        SELECT 'Functional Manager',
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TEmployeeInfo AS Info
        INNER JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Info.EmployeeId
        WHERE Info.FunctionalManager = ${employeeId}
            AND Subject.IsActive = 'Y'

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TLeaveRequest AS LeaveRow
            ON Workflow.RequestTransid = LeaveRow.TransId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = LeaveRow.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR LeaveRow.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('LeaveRequest', 'LeaveCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TAttendanceRegularization AS Regularize
            ON Workflow.RequestTransid = Regularize.TransId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Regularize.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Regularize.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('AttendanceRegularize', 'ARCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TWorkFromHomeRequest AS Wfh
            ON Workflow.RequestTransid = Wfh.TransID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Wfh.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Wfh.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('WorkFromHome', 'WFHCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TOptionalHolidayRequest AS Holiday
            ON Workflow.RequestTransid = Holiday.TransID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Holiday.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Holiday.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('OptionalHolidayRequest', 'OptionalHolidayCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TComp_OffRequestByEmployee AS CompOff
            ON Workflow.RequestTransid = CompOff.CompOffId
            AND CompOff.Status = 'Pending'
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = CompOff.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR CompOff.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'CompOffRequest'

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TCompOffRequest AS CompCredit
            ON Workflow.RequestTransid = CompCredit.TransID
            AND CompCredit.RequestStatus = 'Pending'
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = CompCredit.Employeeid
        WHERE (Workflow.ManagerId = ${employeeId} OR CompCredit.Employeeid = ${employeeId})
            AND Workflow.RequestType = 'CompOffCreditRequest'
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.IsApprove = 0

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TAttendanceOverTimeRequest AS Overtime
            ON Workflow.RequestTransid = Overtime.OverTimeRequestID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Overtime.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Overtime.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('AttendanceOverTime', 'Pre-ApprovalOTDeviationRequest', 'ClaimOverTime')
            AND ISNULL(Workflow.IsDeleted, 0) = 0
            AND Overtime.IsActive = 1
            AND Overtime.IsProcessed = 1

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TPlannedOTRequest AS Planned
            ON Workflow.RequestTransid = Planned.PlannedOTRequestID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Planned.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Planned.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'Pre-ApprovalOTRequest'
            AND ISNULL(Workflow.IsDeleted, 0) = 0

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TClaimLocumRequest AS Locum
            ON Workflow.RequestTransid = Locum.RequestID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Locum.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Locum.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('ClaimLocumRequest', 'ClaimLocumCancellation')
            AND ISNULL(Workflow.IsDeleted, 0) = 0

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TClaimPHRequest AS PhClaim
            ON Workflow.RequestTransid = PhClaim.RequestID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = PhClaim.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR PhClaim.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('ClaimPHRequest', 'ClaimPHCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TEventLeaveClaimRequest AS EventClaim
            ON Workflow.RequestTransid = EventClaim.RequestID
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = EventClaim.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR EventClaim.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType IN ('ClaimEventLeaveRequest', 'ClaimEventLeaveCancellation')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TLeaveEncashmentRequest AS Encash
            ON Workflow.RequestTransid = Encash.RequestId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Encash.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Encash.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'LeaveEncashment'

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TBusinessCards AS Card
            ON Workflow.RequestTransid = Card.BusinessCardId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Card.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Card.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'BusinessCard'

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TResignationDetails AS Resignation
            ON Workflow.RequestTransid = Resignation.ResignationDetailId
            AND Resignation.ApproveStatus NOT IN ('Approved', 'Rejected')
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Resignation.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Resignation.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND ISNULL(Resignation.IsResignationClose, 0) = 0
            AND Workflow.RequestType IN ('ResignationDetails', 'ResignationPullback')

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TActivityDetails AS Activity
            ON Workflow.RequestTransid = Activity.ActivityDetailId
            AND Activity.ApproveStatus NOT IN ('C', 'R')
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Activity.EmployeeId
        WHERE Workflow.ManagerId = ${employeeId}
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'ResignationActivity'

        UNION ALL

        SELECT DISTINCT
            Workflow.RequestType,
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TRequestWorkflows AS Workflow
        INNER JOIN dbo.TPMSEmployeeSelfAppraisal AS Appraisal
            ON Workflow.RequestTransid = Appraisal.TransId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Appraisal.EmployeeId
        WHERE (Workflow.ManagerId = ${employeeId} OR Appraisal.EmployeeId = ${employeeId})
            AND Workflow.IsApprove = 0
            AND Workflow.ApproveStatus = 'P'
            AND Workflow.RequestType = 'SelfAssessment'
            AND Appraisal.FormStatus <> 'Force Closed'

        UNION ALL

        SELECT DISTINCT
            'SelfAssessment',
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TPMSEmployeeSelfAppraisal AS Appraisal
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Appraisal.EmployeeId
        WHERE Appraisal.EmployeeId = ${employeeId}
            AND Appraisal.FormStatus = 'Pending'

        UNION ALL

        SELECT DISTINCT
            'EmployeeGoalSetting',
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TPMSEmployeeGoalMapping AS Goal
        INNER JOIN dbo.TPMSEmployeeGoalSetting AS Setting
            ON Setting.GoalSettingId = Goal.GoalSettingId
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Goal.Employeeid
        WHERE Goal.Employeeid = ${employeeId}
            AND Goal.GoalStatus NOT IN ('Closed', 'Pending', 'Force Closed', 'Freezed')
            AND Goal.FormApproved = 0
            AND ISNULL(Setting.IsDeleted, 0) = 0

        UNION ALL

        SELECT DISTINCT
            'Confirmation',
            LTRIM(RTRIM(CONCAT_WS(' ', Subject.FName, Subject.MiddleName, Subject.LName)))
        FROM dbo.TCMSEmployeeConfirmation AS Confirmation
        LEFT JOIN dbo.TEmployee AS Subject
            ON Subject.EmployeeId = Confirmation.Employeeid
        WHERE Confirmation.Employeeid = ${employeeId}
            AND Confirmation.FormStatus = 'Pending'

        UNION ALL

        SELECT 'ROLES', RoleRow.RoleName
        FROM dbo.TRoleManagement AS RoleRow
        INNER JOIN dbo.tRoleEmployeeMapping AS Mapping
            ON RoleRow.RoleId = Mapping.Roleid
        WHERE Mapping.Employeeid = ${employeeId}
            AND ISNULL(RoleRow.IsDelete, 0) = 0
            AND RoleRow.isactive = 'Y'
    ) AS Blockers
  `;

  return [...mapBlockers(assets), ...mapBlockers(pending)].slice(0, SEPARATION_CHILD_CAP);
}
