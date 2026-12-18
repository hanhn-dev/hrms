SELECT TOP 100 * FROM TEmployeeFamilyDetails WHERE EmployeeFamilyDetailID = 9761
UPDATE TEmployeeFamilyDetails SET Minor = NULL WHERE EmployeeFamilyDetailID = 9761
UPDATE TEmployeeFamilyDetails SET DateOfBirth = '2021-05-21' WHERE EmployeeFamilyDetailID = 9761



SELECT   TOP 100 crd.*
FROM     TMyDetailsChangeRequestDetails AS crd
         INNER JOIN
         TMyDetailsChangeRequests AS cr
         ON crd.ChangeRequestId = crd.ChangeRequestId
WHERE    cr.EmployeeId = 1434
ORDER BY crd.ChangeRequestId DESC;

SELECT TOP 100 IsMinor,
               DOB,
               *
FROM   TEmployeeNominee_Details
WHERE  EmployeeId = 1434;

SELECT   TOP 100 IsMinor,
                 DOB,
                 *
FROM     TEmployeeNominee_Details_History
WHERE    EmployeeID = 1434
ORDER BY CreatedDateUtc DESC;

SELECT TOP 100 FieldType_JSON_SQL,
               *
FROM   TEmployeeDetail_Fields
WHERE  DisplayText LIKE '%Branch Name%'
       AND EmployerID = 10;

SELECT DISTINCT TB.BranchName AS ID,
                TB.BranchName AS Value,
                TBK.BankName AS Filter
FROM   TBankBranchDetails AS TB
       INNER JOIN
       TBank AS TBK
       ON TB.BankId = TBK.BankId
WHERE  TB.Employerid = @Employerid
       AND TBK.Bankname IS NOT NULL
       AND TB.BranchName <> '';

SELECT TOP 100 ValidationRule,
               IsValidate,
               FieldType_JSON_SQL,
               DisplayText,
               *
FROM   TEmployeeDetail_Fields
WHERE  SectionID = 14
       AND EmployerID = 10;

DECLARE @Calendar TABLE (
  CalendarId                                   INT            ,
  CalendarName                                 NVARCHAR (1000),
  CalendarDesc                                 NVARCHAR (1000),
  IsActive                                     NVARCHAR (10)  ,
  UpdatedBy                                    INT            ,
  Updatedate                                   DATETIME       ,
  CreatedBy                                    INT            ,
  CreatedDate                                  DATETIME       ,
  Employerid                                   INT            ,
  AllowHolidayOnWeeklyOff                      VARCHAR (10)   ,
  IsHolidayPrecendenceOverWeeklyOff            VARCHAR (10)   ,
  IsHolidayPrecendenceOverWeeklyOffDisplayText VARCHAR (1000) );

INSERT INTO @Calendar
EXECUTE SP_AdminMstr_GetCalendar @employerid;

EXEC SP_Mydetails_Enhanced_GetEmpHistoryDetails 1431

SELECT COUNT(*) FROM TEmployeedetailCustomFields
SELECT COUNT(*) FROM TProcessedBatchResult

sp_helpindex TEmployeedetailCustomFields

SELECT TOP 10 * FROM TEmployeedetailCustomFieldValues ORDER BY 1 DESC

sp_help 'TEmployeedetailCustomFieldValues'

sp_helptext 'SP_Mydetails_Enhanced_GetEmpContactHistoryDetails'

SELECT TOP 100 * FROM TEmployeeDetail_Fields WHERE FieldName LIKE '%Amount%' and employerid = 20

SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE '%Nomination%'



sp_help 'TPastEmploymentDetails'
sp_help 'TEducationDetails'
sp_help 'TEmployeeNomination'

SELECT
       Fields.FieldID,
       Fields.FieldName,
       Fields.Length,
       Fields.DisplayText,
       Fields.ValidationRule,
       Fields.FieldType_JSON_SQL,
       Fields.IsValidate,
       Fields.SectionID,
       Section.Section,
       Fields.EmployerId,
       Fields.CountryID,
       Country.NICENAME AS CountryName,
       Fields.DisplayOrder,
       Fields.FieldEntity,
       Fields.FieldTypeID,
       FieldType.FieldType,
       Fields.IsMandatory,
       Fields.IsHidden,
       Fields.IsActive,
       Fields.IsDefault,
       Fields.DB_Table,
       Fields.DB_Column
FROM dbo.TEmployeeDetail_Fields AS Fields
LEFT JOIN dbo.TEmployeeDetail_Section AS Section ON Section.SectionID = Fields.SectionID
LEFT JOIN dbo.TFieldType_LookUp AS FieldType ON FieldType.FieldTypeID = Fields.FieldTypeID
LEFT JOIN dbo.TCOUNTRY AS Country ON Country.ID = Fields.CountryID
AND Fields.CountryID <> 0
WHERE Fields.EmployerId = 10
AND Section.Section LIKE '%Past%'
AND ISNULL(Fields.IsDeleted, 0) = 0
ORDER BY Fields.SectionID, Fields.DisplayOrder, Fields.FieldName,Fields.FieldID

SELECT TOP 100 * FROM TEmployeeDetail_Fields_Master WHERE FieldName LIKE '%Date of Birth%'

SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE '%past%'


sp_help 'TPastEmploymentDetails'




DECLARE @FieldIDs VARCHAR(MAX);
SELECT @FieldIDs = STRING_AGG(FieldID, ',') FROM TEmployeeDetail_Fields AS edf
INNER JOIN TEmployeeDetail_Section AS eds ON edf.SectionID = eds.SectionID
WHERE eds.Section LIKE '%Current Employment%'AND edf.IsActive = 1 AND
EXEC SP_MyDetails_GetEmployeeDetailsForGivenFields '2595', @FieldIDs

EXEC dbo.SP_Mydetails_GetNomineeDetails
	@employeeId = 2595


SELECT FieldType_JSON_SQL FROM TEmployeeDetail_Fields WHERE SectionID = 14 and FieldName LIKE '%Review%'

EXEC SP_GetCountryOfEmployment 10

SELECT COUNT(DISTINCT EmailID) FROM TEmployee WHERE EmailID IS NOT NULL
SELECT COUNT(EmployeeID) FROM TEmployee WHERE EmailID IS NOT NULL

SELECT TOP 200 * FROM TEducationDetails WHERE EmployeeID = 1431 ORDER BY 1 DESC 
SELECT TOP 200 * FROM TEmployeeDetail_Section ORDER BY 1 DESC


SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME LIKE '%Education%'

EXEC Usp_Mydetails_Enhanced_EmployeeSummary 4070

DECLARE @ManagerId INT = 1431;
DECLARE @SubjectId INT = 1434;

-- Requested Org 10,46,61,84,85,89,90,106,186,189,193,261,293


EXEC [dbo].[Sp_ApproveRejectMyDetailsReview] @EmployeeId = 1431,   -- int                    
                                              @LoggedInUser = 1435, -- int                    
                                              @EmployerId = 10,   -- int                    
                                              @RequestType = 'EmploymentTypeChange', -- varchar(250)                    
                                              @Status = 'Approved',      -- varchar(100)                    
                                              @Comments = 'TEST'     -- varchar(2000)    


SELECT * FROM THrmsModules
SELECT * FROM TModulePages

SELECT mp.ModulePageId, mp.ModulePageName, mp.PageDescription, mp.MappedAppPage, m.ModuleName
FROM dbo.TModulePages mp
JOIN dbo.THrmsModules m ON m.ModuleId = mp.PageModuleId
WHERE mp.ModulePageName = 'MyDetails'
   OR m.ModuleName = 'My Details';

DECLARE @FieldIDs VARCHAR(MAX);
SELECT @FieldIDs = STRING_AGG(FieldID, ',') FROM TEmployeeDetail_Fields AS edf
INNER JOIN TEmployeeDetail_Section AS eds ON edf.SectionID = eds.SectionID
WHERE edf.EmployerID = 20 AND eds.Section LIKE '%Education Details%'AND edf.IsActive = 1 AND edf.CountryID IN (0, 99)

SELECT @FieldIDs

SELECT TOP 100 * FROM TEmployeeDetail_Fields WHERE EmployerId = 20 AND SectionID = 7 AND CountryID IN (0, 99)

EXEC SP_MyDetails_GetEmployeeDetailsForGivenFields '36116', @FieldIDs


DECLARE @Universities TABLE (     UniversityId INT,     UniversityName NVARCHAR(100) )  INSERT INTO @Universities EXEC SP_CM_GetUniversityDet 20  SELECT UniversityId AS ID, UniversityName AS Value FROM @Universities

sp_help TUniversity
sp_helptext SP_AdminEMP_DisBDayAnnivrNotification

SELECT UnitID as ID,UnitName Value FROM dbo.TOrgHierarchyDetails  WITH(NOLOCK)  
  WHERE Employerid in (Select value from string_split('25',',')) and IsActive='Y'
  UNION
  SELECT UnitID as ID,UnitName Value FROM dbo.TOrgHierarchyDetails  WITH(NOLOCK)  
  WHERE UnitID=(Select BusinessUnitID from TemployeeInfo where EmployeeId=2667) and IsActive='Y'

SELECT TOP 100 * FROM TUsers 

EXEC Sp_Mydetails_Enhanced_Advancedfilerdropdown '25', 2667, 'Business Unit'


SELECT TOP 100 * FROM 

SELECT TOP 100 * FROM TProcessedBatchResult WHERE UploadID = 1947

SELECT TOP 100 * FROM TEmployeeDetail_Upload_Creation_Finalizing WHERE UploadID =1947

select EmployeeId, EmailID from TEmployee WHERE EmployeeId = 43302 OR EmailID like 'zh.202608843@gmail.com'
SELECT TOP 100 * FROM TEmployee WHERE EmployeeID = 43302
SELECT TOP 100 * FROM TemployeeInfo WHERE EmployeeID = 43302

SELECT EmployeeId, EmailId, IsActive, EmployerId
FROM dbo.TEmployee
WHERE EmployeeId = 43302;

SELECT EmployeeId, EmailId, IsActive, EmployerId
FROM dbo.TEmployee
WHERE EmailId LIKE '%202608843%';

DECLARE @FieldIDs VARCHAR(MAX);
SELECT @FieldIDs = STRING_AGG(FieldID, ',') FROM TEmployeeDetail_Fields AS edf
INNER JOIN TEmployeeDetail_Section AS eds ON edf.SectionID = eds.SectionID
WHERE edf.EmployerID =  AND eds.Section LIKE '%%'AND edf.IsActive = 1
EXEC SP_MyDetails_GetEmployeeDetailsForGivenFields '43302', '99947,99898,99899,99900,99901,99902,99903,99904,99905,99906,99908,99909,99910,99907,99911,99917,99920,99922,99924,99926,99928,99930,99932,99934,99936,99938,99940,99942,99949,99951,99919,99921,99923,99925,99927,99929,99931,99933,99935,99937,99939,99941,99948,99950,99912,99918,99943,99944,99945,99946,99913,99915,99914,99916'

SELECT TOP 100 * FROM TEmployeeDetail_Upload_Section WHERE UploadID = 1947

EXEC SP_BulkProfileUpdate_LocationByLogin_Org_Country 1431, 10, 99

EXEC SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country 1431, 10, 99

sp_helptext 'SP_BulkProfileUpdate_BusinessUnitByLogin_Org_Country'

SELECT TOP 100 EmploymentNumber, * FROM TEmployeeInfo WHERE EmploymentNumber = '9998'

SELECT TOP 100 EmploymentNumber, * FROM TEmployeeINfo WHERE EmploymentNumber IN ('45453', '9999')

SELECT TOP 100 * FROM TEmployeeInfoHistory
SELECT TOP 100 * FROM TEmployeeInfoHistory WHERE EmployeeId = 3415 AND EmploymentNumber = '9999' ORDER BY 1 DESC

SELECT TOP 100 DeactivationComments, HRComments, EmployeeId FROM TResignationDetails WHERE EmployeeID = 2491 OR EmploymentNumber = '10015'
SELECT TOP 100 * FROM TTerminationDetail WHERE EmployeeID = 2491


EXEC SP_EmployeeSearch_GetEmploymentStatusChangeHistory 1852


SELECT TOP 100 * FROM TVisaType

SELECT TOP 100 * FROM TEmployeeInfo WHERE EmploymentNumber = '066300'

DECLARE @SourceEmployeeId INT = 2612 /* your inactive employee id */;

DECLARE @EmployerId INT, @EmploymentTypeId INT, @RootEmployerId INT;
DECLARE @IsSeqWithRoot CHAR(1), @Digits INT, @PadZeros CHAR(1);
DECLARE @PrefixBit BIT, @PrefixLetter VARCHAR(10);
DECLARE @MaxInGeneratorScope BIGINT, @Generated VARCHAR(200);

SELECT
  @EmployerId = ei.EmployerID,
  @EmploymentTypeId = ei.EmploymentTypeID
FROM dbo.TEmployeeInfo ei
WHERE ei.EmployeeId = @SourceEmployeeId;

SELECT
  @RootEmployerId = ted.Rootemployerid,
  @IsSeqWithRoot = ted.IsSequenceWithRootOrganization
FROM dbo.TemployerDetails ted
WHERE ted.EmployerId = @EmployerId;

-- Digit/zero settings come from ROOT when sequence-with-root is Y
SELECT
  @Digits = ted.NumberOfDigitsEmpNo,
  @PadZeros = ted.IsPrecedWithZeros
FROM dbo.TemployerDetails ted
WHERE ted.EmployerID = CASE WHEN @IsSeqWithRoot = 'Y' THEN @RootEmployerId ELSE @EmployerId END;

SELECT
  @PrefixBit = t.PrefixCharacter,
  @PrefixLetter = t.PrefixLetter
FROM dbo.TMEmploymentTypes t
WHERE t.EmploymentTypeID = @EmploymentTypeId;

-- Same MAX scope as UFN_Generate_EmploymentNumber
IF @IsSeqWithRoot = 'Y'
  SELECT @MaxInGeneratorScope = ISNULL(MAX(CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT)), 0)
  FROM dbo.TEmployeeInfo
  WHERE dbo.FN_OnlyDigits(EmploymentNumber) IS NOT NULL
    AND TRY_CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT) IS NOT NULL
    AND RootEmployerId = @RootEmployerId;
ELSE
  SELECT @MaxInGeneratorScope = ISNULL(MAX(CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT)), 0)
  FROM dbo.TEmployeeInfo
  WHERE dbo.FN_OnlyDigits(EmploymentNumber) IS NOT NULL
    AND TRY_CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT) IS NOT NULL
    AND EmployerId = @EmployerId;

SET @Generated = dbo.UFN_Generate_EmploymentNumber('', @EmploymentTypeId, @EmployerId);

SELECT
  @EmployerId AS EmployerId,
  @RootEmployerId AS RootEmployerId,
  @IsSeqWithRoot AS IsSequenceWithRootOrganization,
  @Digits AS NumberOfDigitsEmpNo,
  @PadZeros AS IsPrecedWithZeros,
  @PrefixBit AS PrefixCharacter,
  @PrefixLetter AS PrefixLetter,
  @MaxInGeneratorScope AS MaxDigitsInGeneratorScope,
  @MaxInGeneratorScope + 1 AS NextNumeric,
  @Generated AS GeneratedEmploymentNumber,
  CASE
    WHEN EXISTS (
      SELECT 1 FROM dbo.TEmployeeInfo
      WHERE EmploymentNumber = @Generated AND EmployerId = @EmployerId
    ) THEN 'YES - this is why copy returns STATUS 2'
    ELSE 'NO - collision not on this employer'
  END AS ExactMatchOnEmployer;

  -- A) Employees on THIS employer whose RootEmployerId is missing or wrong
--    (excluded from MAX when IsSequenceWithRootOrganization = 'Y')
SELECT
  ei.EmployeeId,
  ei.EmploymentNumber,
  ei.EmployerId,
  ei.RootEmployerId,
  dbo.FN_OnlyDigits(ei.EmploymentNumber) AS DigitsOnly
FROM dbo.TEmployeeInfo ei
WHERE ei.EmployerId = 25
  AND (
    ei.RootEmployerId IS NULL
    OR ei.RootEmployerId <> 24
  )
ORDER BY TRY_CAST(dbo.FN_OnlyDigits(ei.EmploymentNumber) AS BIGINT) DESC;

-- B) Compare max in generator scope vs max on this employer alone
SELECT
  'Generator scope (RootEmployerId)' AS Scope,
  MAX(TRY_CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT)) AS MaxDigits
FROM dbo.TEmployeeInfo
WHERE RootEmployerId = 24
  AND dbo.FN_OnlyDigits(EmploymentNumber) IS NOT NULL

UNION ALL

SELECT
  'Employer scope only',
  MAX(TRY_CAST(dbo.FN_OnlyDigits(EmploymentNumber) AS BIGINT))
FROM dbo.TEmployeeInfo
WHERE EmployerId = 25
  AND dbo.FN_OnlyDigits(EmploymentNumber) IS NOT NULL;


SELECT TOP 100 * FROM TEmployeeDetail_Section_Category
SELECT TOP 100 * FROM TEmployeeDetail_Fields

SELECT TOP 100 * FROM TEmployeeNominationCategory

SELECT TOP 100 * FROM TEmployeeNomination


sp_helptext SP_EMPMD_GetEmpNominationCategory EmployerID

SELECT TOP 100 * FROM TEmployeeDetail_Section_Category
SELECT TOP 100 * FROM TEmployeeDetail_Category

SELECT TOP 100 * FROM TFieldType_LookUp