# Commercial Credit & Wealth Disclosure 21-Field Form Schema

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/data/financialFormSchema.js`](../frontend/src/data/financialFormSchema.js)

---

## 1. Section Breakdown & Field Matrix (`FINANCIAL_FORM_SECTIONS`)

### 1.1 Personal Information (`personal` — 5 Fields)
- `fullName`: Full Legal Name (`text`, Required; requires >= 3 chars and first + last space separation)
- `email`: Primary Email Address (`email`, Required)
- `phone`: Direct Phone Number (`tel`, Required; `10–15` numeric digits)
- `dateOfBirth`: Date of Birth (`date`, Required; applicant age `18–110`)
- `taxId`: SSN / Federal Tax ID (`text`, Required; strictly `9` numeric digits)

### 1.2 Employment & Occupation (`employment` — 4 Fields)
- `employmentStatus`: Employment Classification (`select`, Required: `full_time`, `self_employed`, `part_time`, `retired`, `unemployed`)
- `employerName`: Employer / Registered Business Name (`text`; conditionally required when employed)
- `jobTitle`: Official Job Title / Role (`text`; conditionally required when employed)
- `yearsAtEmployer`: Tenure at Current Employer (`number`, Required; range `0–70`, step `0.5`)

### 1.3 Income & Compensation Breakdown (`income` — 4 Fields)
- `annualIncome`: Adjusted Gross Annual Income (`number`, Required; `> 0`)
- `monthlyNetIncome`: Monthly Net Take-Home Pay (`number`, Required; `>= 0` and annualized net `<= 1.05 * annualIncome`)
- `additionalIncome`: Annual Bonus, Dividends & Secondary Income (`number`, Optional; `>= 0`)
- `incomeVerificationType`: Primary Income Verification Method (`select`, Required: `w2_paystubs`, `tax_returns_1040`, `bank_statements`, `cpa_letter`)

### 1.4 Liquid Assets & Capital Reserves (`assets` — 4 Fields)
- `checkingSavingsBalance`: Total Checking & Savings Cash (`number`, Required; `>= 0`)
- `investmentPortfolioValue`: Taxable Stocks, Bonds & Brokerage Value (`number`, Optional; `>= 0`)
- `retirementAccountsValue`: 401(k), IRA & Pension Reserves (`number`, Optional; `>= 0`)
- `realEstateMarketValue`: Owned Real Estate Estimated Market Value (`number`, Optional; `>= 0`)

### 1.5 Liabilities & Debt Service Obligations (`liabilities` — 4 Fields)
- `monthlyHousingPayment`: Monthly Primary Mortgage or Rent (`number`, Required; `>= 0`)
- `totalCreditCardDebt`: Total Revolving Credit Card Balances (`number`, Required; `>= 0`)
- `autoAndStudentLoans`: Auto, Student & Installment Loan Balances (`number`, Optional; `>= 0`)
- `monthlyDebtService`: Total Monthly Minimum Debt Obligations (`number`, Required; `>= 0`)

---

## 2. Schema & Validation Helpers

- `ALL_FORM_FIELDS`: Flattened list of all 21 field descriptors tagged with their parent `section` ID.
- `createInitialFormValues()`: Generates a clean 21-key map initialized to empty strings `""`.
- `validateField(name, rawValue, allValues)`: Runs per-field validation and cross-field rules (such as conditional `employerName`/`jobTitle` checks, `monthlyNetIncome` vs `annualIncome` bounds, `Number.isFinite` checks rejecting `Infinity`, and strict `YYYY-MM-DD` calendar date verification preventing invalid rollovers like `2000-02-30`).
- `validateAllFields(values = {})`: Validates all 21 fields (safely normalizing `null` or non-object inputs) and returns `{ isValid, errors }`.
