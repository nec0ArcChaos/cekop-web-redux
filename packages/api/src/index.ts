import createClient from "openapi-fetch";
import type { components, paths } from "./schema.ts";

type Schemas = components["schemas"];

export type User = Schemas["User"];
export type Permission = User["permissions"][number];
export type Employee = Schemas["Employee"];
export type EmployeeInput = Schemas["EmployeeInput"];
export type TemporaryLogin = Schemas["TemporaryLogin"];
export type Role = Schemas["Role"];
export type RoleInput = Schemas["RoleInput"];
export type Reservation = Schemas["Reservation"];
export type ReservationInput = Schemas["ReservationInput"];
export type ReservationEdit = Schemas["ReservationEdit"];
export type ReservationConfirmation = Schemas["ReservationConfirmation"];
export type ReservationStatusChange = Schemas["ReservationStatusChange"];
export type ReservationDay = Schemas["ReservationDay"];
export type ReservationOptions = Schemas["ReservationOptions"];
export type ReservationSettings = Schemas["ReservationSettings"];
export type ReservationSchedule = Schemas["ReservationSchedule"];
export type ReservationMessages = Schemas["ReservationMessages"];
export type ReservationWebsite = Schemas["ReservationWebsite"];
export type ReservationPrice = Schemas["ReservationPrice"];
export type ReservationPriceChange = Schemas["ReservationPriceChange"];
export type ReservationPayment = Schemas["ReservationPayment"];
export type ReservationPaymentCancellation =
  Schemas["ReservationPaymentCancellation"];
export type ReservationItem = Schemas["ReservationItem"];
export type Payment = Schemas["Payment"];
export type PaymentMethod = Payment["method"];
export type Preparation = Schemas["Preparation"];
export type Bartender = Schemas["Bartender"];
export type BartenderName = Schemas["BartenderName"];
export type BartenderEdit = Schemas["BartenderEdit"];
export type Closing = Schemas["Closing"];
export type ClosingInput = Schemas["ClosingInput"];
export type Category = Schemas["Category"];
export type CategoryInput = Schemas["CategoryInput"];
export type Product = Schemas["Product"];
export type ProductInput = Schemas["ProductInput"];
export type ProductEdit = Schemas["ProductEdit"];
export type Variant = Schemas["Variant"];
export type VariantInput = Schemas["VariantInput"];
export type MenuRow = Schemas["MenuRow"];
export type MenuChanges = Schemas["MenuChanges"];
export type ProductChange = Schemas["ProductChange"];
export type DayTotal = Schemas["DayTotal"];
export type DaySales = Schemas["DaySales"];
export type Sale = Schemas["Sale"];
export type SoldItem = Schemas["SoldItem"];
export type KeyName = Schemas["KeyName"];
export type SalesFile = Schemas["SalesFile"];
export type FileItem = Schemas["FileItem"];
export type ImportedDay = Schemas["ImportedDay"];
export type CashierKey = Schemas["CashierKey"];
export type CashierKeyInput = Schemas["CashierKeyInput"];
export type SalesCancellation = Schemas["SalesCancellation"];
export type Report = Schemas["Report"];
export type ItemTotal = Schemas["ItemTotal"];
export type Expense = Schemas["Expense"];
export type ExpenseUnit = Expense["unit"];
export type ExpenseInput = Schemas["ExpenseInput"];
export type ExpenseCancellation = Schemas["ExpenseCancellation"];
export type ExpenseCategory = Schemas["ExpenseCategory"];
export type ExpenseCategoryInput = Schemas["ExpenseCategoryInput"];
export type ExpenseRow = Schemas["ExpenseRow"];
export type ImportedExpenses = Schemas["ImportedExpenses"];
export type Finance = Schemas["Finance"];
export type FinanceTotals = Schemas["FinanceTotals"];
export type FinancePeriod = Schemas["FinancePeriod"];
export type ExpenseTotal = Schemas["ExpenseTotal"];
export type Ingredient = Schemas["Ingredient"];
export type IngredientInput = Schemas["IngredientInput"];
export type IngredientEdit = Schemas["IngredientEdit"];
export type StockUnit = Ingredient["unit"];
export type Batch = Schemas["Batch"];
export type BatchInput = Schemas["BatchInput"];
export type BatchEdit = Schemas["BatchEdit"];
export type BatchName = Schemas["BatchName"];
export type RecipeLine = Schemas["RecipeLine"];
export type RecipeLineInput = Schemas["RecipeLineInput"];
export type StockOverview = Schemas["StockOverview"];
export type StockLevel = Schemas["StockLevel"];
export type IngredientHistory = Schemas["IngredientHistory"];
export type StockMovement = Schemas["StockMovement"];
export type StockPurchase = Schemas["StockPurchase"];
export type StockPurchaseInput = Schemas["StockPurchaseInput"];
export type StockPurchaseLine = Schemas["StockPurchaseLine"];
export type StockPurchaseCancellation = Schemas["StockPurchaseCancellation"];
export type MenuRecipe = Schemas["MenuRecipe"];
export type MenuRecipeEdit = Schemas["MenuRecipeEdit"];
export type StockUsage = Schemas["StockUsage"];
export type UsedIngredient = Schemas["UsedIngredient"];
export type SoldWithoutRecipe = Schemas["SoldWithoutRecipe"];
export type UsageSource = SoldWithoutRecipe["source"];
export type UsageRecountInput = Schemas["UsageRecountInput"];
export type UsageRecount = Schemas["UsageRecount"];

/** Use it through `call`, for example `call(api.GET("/me"))`. */
export const api = createClient<paths>({ baseUrl: `${location.origin}/api` });

/** The message is in Indonesian and can be shown as it is. */
export class ApiError extends Error {
  /** The HTTP status, or 0 if the server did not answer. */
  readonly status: number;
  /** Messages for fields of the form, by field name. */
  readonly fields: Record<string, string>;

  constructor(status: number, problem?: Schemas["Error"]) {
    super(
      problem?.detail ??
        "Server tidak bisa dihubungi. Cek koneksinya, lalu coba lagi.",
    );
    this.name = "ApiError";
    this.status = status;
    this.fields = Object.fromEntries(
      (problem?.fields ?? []).map(({ name, message }) => [name, message]),
    );
  }
}

type Result = { data?: unknown; error?: unknown; response: Response };
type Data<R> = R extends { data: infer T } ? T : never;

/** Returns what the server sent, or throws an `ApiError`. */
export async function call<R extends Result>(
  request: Promise<R>,
): Promise<Data<R>> {
  const { data, error, response } = await request.catch(() => {
    throw new ApiError(0);
  });
  if (response.ok) return data as Data<R>;
  throw new ApiError(response.status, isProblem(error) ? error : undefined);
}

function isProblem(error: unknown): error is Schemas["Error"] {
  return typeof error === "object" && error !== null && "detail" in error;
}
