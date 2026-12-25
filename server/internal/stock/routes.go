package stock

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for ingredients, batches, the recipes of the menu,
// and what is in stock.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-ingredients",
		Method:      http.MethodGet,
		Path:        "/ingredients",
		Summary:     "List the ingredients by name, also the ones that are switched off",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleListIngredients)

	huma.Register(api, huma.Operation{
		OperationID:   "add-ingredient",
		Method:        http.MethodPost,
		Path:          "/ingredients",
		Summary:       "Add an ingredient",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageStock),
	}, s.handleAddIngredient)

	huma.Register(api, huma.Operation{
		OperationID: "edit-ingredient",
		Method:      http.MethodPut,
		Path:        "/ingredients/{id}",
		Summary:     "Change an ingredient",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleEditIngredient)

	huma.Register(api, huma.Operation{
		OperationID: "set-ingredient-active",
		Method:      http.MethodPut,
		Path:        "/ingredients/{id}/active",
		Summary:     "Stop offering an ingredient for recipes, or offer it again",
		Description: "Recipes that have it keep it.",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleSetIngredientActive)

	huma.Register(api, huma.Operation{
		OperationID: "list-batches",
		Method:      http.MethodGet,
		Path:        "/batches",
		Summary:     "List the batches by name, with their recipes, also the ones that are switched off",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleListBatches)

	huma.Register(api, huma.Operation{
		OperationID:   "add-batch",
		Method:        http.MethodPost,
		Path:          "/batches",
		Summary:       "Add a batch with its recipe",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageStock),
	}, s.handleAddBatch)

	huma.Register(api, huma.Operation{
		OperationID: "edit-batch",
		Method:      http.MethodPut,
		Path:        "/batches/{id}",
		Summary:     "Change a batch and its recipe",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleEditBatch)

	huma.Register(api, huma.Operation{
		OperationID: "set-batch-active",
		Method:      http.MethodPut,
		Path:        "/batches/{id}/active",
		Summary:     "Stop offering a batch for recipes, or offer it again",
		Description: "Recipes that have it keep it.",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleSetBatchActive)

	huma.Register(api, huma.Operation{
		OperationID: "get-stock",
		Method:      http.MethodGet,
		Path:        "/stock",
		Summary:     "Get what is left of every ingredient at the end of a day, and what it is worth",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleOverview)

	huma.Register(api, huma.Operation{
		OperationID: "get-ingredient-history",
		Method:      http.MethodGet,
		Path:        "/ingredients/{id}/history",
		Summary:     "List what changed the stock of an ingredient from one date to another",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleHistory)

	huma.Register(api, huma.Operation{
		OperationID: "list-stock-purchases",
		Method:      http.MethodGet,
		Path:        "/stock/purchases",
		Summary:     "List what was bought from one date to another, the newest first",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleListPurchases)

	huma.Register(api, huma.Operation{
		OperationID:   "add-stock-purchases",
		Method:        http.MethodPost,
		Path:          "/stock/purchases",
		Summary:       "Write down what was bought",
		Description:   "Every line becomes a purchase of its own.",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageStock),
	}, s.handleAddPurchases)

	huma.Register(api, huma.Operation{
		OperationID: "get-stock-purchase",
		Method:      http.MethodGet,
		Path:        "/stock/purchases/{id}",
		Summary:     "Get a purchase",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleGetPurchase)

	huma.Register(api, huma.Operation{
		OperationID: "cancel-stock-purchase",
		Method:      http.MethodPut,
		Path:        "/stock/purchases/{id}/cancellation",
		Summary:     "Cancel a purchase that was wrong",
		Description: "It is kept, with the reason, and no longer counts.",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleCancelPurchase)

	huma.Register(api, huma.Operation{
		OperationID: "list-menu-recipes",
		Method:      http.MethodGet,
		Path:        "/menu-recipes",
		Summary:     "List what is on the menu with its recipe, in the order of the menu",
		Description: "Also what is no longer on the menu but has a recipe.",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleListMenuRecipes)

	huma.Register(api, huma.Operation{
		OperationID: "save-menu-recipe",
		Method:      http.MethodPut,
		Path:        "/menu-recipes/{variantId}",
		Summary:     "Give an item on the menu a recipe, or another one",
		Description: "What was sold before keeps what it took, until those days are counted again.",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleSaveMenuRecipe)

	huma.Register(api, huma.Operation{
		OperationID: "get-stock-usage",
		Method:      http.MethodGet,
		Path:        "/stock/usage",
		Summary:     "Get what was used from one date to another, and what it was worth",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleUsage)

	huma.Register(api, huma.Operation{
		OperationID: "recount-stock-usage",
		Method:      http.MethodPost,
		Path:        "/stock/usage/recount",
		Summary:     "Count what was sold from one date to another again, with the recipes as they are now",
		Metadata:    auth.Require(auth.ManageStock),
	}, s.handleRecount)
}

type activeInput struct {
	ID   int64 `path:"id"`
	Body struct {
		Active bool `json:"active"`
	}
}

type ingredientsOutput struct {
	Body []Ingredient
}

func (s *Service) handleListIngredients(ctx context.Context, _ *struct{}) (*ingredientsOutput, error) {
	list, err := s.ingredients(ctx)
	if err != nil {
		return nil, err
	}
	return &ingredientsOutput{Body: list}, nil
}

type ingredientOutput struct {
	Body Ingredient
}

func (s *Service) handleAddIngredient(ctx context.Context, input *struct{ Body IngredientInput }) (*ingredientOutput, error) {
	added, err := s.addIngredient(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &ingredientOutput{Body: added}, nil
}

type editIngredientInput struct {
	ID   int64 `path:"id"`
	Body IngredientEdit
}

func (s *Service) handleEditIngredient(ctx context.Context, input *editIngredientInput) (*ingredientOutput, error) {
	edited, err := s.editIngredient(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
	if err != nil {
		return nil, err
	}
	return &ingredientOutput{Body: edited}, nil
}

func (s *Service) handleSetIngredientActive(ctx context.Context, input *activeInput) (*struct{}, error) {
	return nil, s.setIngredientActive(ctx, auth.CurrentUser(ctx), input.ID, input.Body.Active)
}

type batchesOutput struct {
	Body []Batch
}

func (s *Service) handleListBatches(ctx context.Context, _ *struct{}) (*batchesOutput, error) {
	list, err := s.batches(ctx)
	if err != nil {
		return nil, err
	}
	return &batchesOutput{Body: list}, nil
}

type batchOutput struct {
	Body Batch
}

func (s *Service) handleAddBatch(ctx context.Context, input *struct{ Body BatchInput }) (*batchOutput, error) {
	added, err := s.addBatch(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &batchOutput{Body: added}, nil
}

type editBatchInput struct {
	ID   int64 `path:"id"`
	Body BatchEdit
}

func (s *Service) handleEditBatch(ctx context.Context, input *editBatchInput) (*batchOutput, error) {
	edited, err := s.editBatch(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
	if err != nil {
		return nil, err
	}
	return &batchOutput{Body: edited}, nil
}

func (s *Service) handleSetBatchActive(ctx context.Context, input *activeInput) (*struct{}, error) {
	return nil, s.setBatchActive(ctx, auth.CurrentUser(ctx), input.ID, input.Body.Active)
}

type overviewInput struct {
	Date string `query:"date" format:"date" doc:"Today if it is left out"`
}

type overviewOutput struct {
	Body StockOverview
}

func (s *Service) handleOverview(ctx context.Context, input *overviewInput) (*overviewOutput, error) {
	overview, err := s.overview(ctx, input.Date)
	if err != nil {
		return nil, err
	}
	return &overviewOutput{Body: overview}, nil
}

type periodInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type historyInput struct {
	ID   int64  `path:"id"`
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type historyOutput struct {
	Body IngredientHistory
}

func (s *Service) handleHistory(ctx context.Context, input *historyInput) (*historyOutput, error) {
	history, err := s.history(ctx, input.ID, input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &historyOutput{Body: history}, nil
}

type purchasesOutput struct {
	Body []StockPurchase
}

func (s *Service) handleListPurchases(ctx context.Context, input *periodInput) (*purchasesOutput, error) {
	list, err := s.purchases(ctx, input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &purchasesOutput{Body: list}, nil
}

func (s *Service) handleAddPurchases(ctx context.Context, input *struct{ Body StockPurchaseInput }) (*purchasesOutput, error) {
	added, err := s.addPurchases(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &purchasesOutput{Body: added}, nil
}

type purchaseOutput struct {
	Body StockPurchase
}

type idInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleGetPurchase(ctx context.Context, input *idInput) (*purchaseOutput, error) {
	purchase, err := getPurchase(ctx, s.queries, input.ID)
	if err != nil {
		return nil, err
	}
	return &purchaseOutput{Body: purchase}, nil
}

type cancelPurchaseInput struct {
	ID   int64 `path:"id"`
	Body StockPurchaseCancellation
}

func (s *Service) handleCancelPurchase(ctx context.Context, input *cancelPurchaseInput) (*purchaseOutput, error) {
	purchase, err := s.cancelPurchase(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
	if err != nil {
		return nil, err
	}
	return &purchaseOutput{Body: purchase}, nil
}

type menuRecipesOutput struct {
	Body []MenuRecipe
}

func (s *Service) handleListMenuRecipes(ctx context.Context, _ *struct{}) (*menuRecipesOutput, error) {
	list, err := s.menu(ctx)
	if err != nil {
		return nil, err
	}
	return &menuRecipesOutput{Body: list}, nil
}

type saveMenuRecipeInput struct {
	VariantID int64 `path:"variantId"`
	Body      MenuRecipeEdit
}

type menuRecipeOutput struct {
	Body MenuRecipe
}

func (s *Service) handleSaveMenuRecipe(ctx context.Context, input *saveMenuRecipeInput) (*menuRecipeOutput, error) {
	saved, err := s.saveMenuRecipe(ctx, auth.CurrentUser(ctx), input.VariantID, input.Body)
	if err != nil {
		return nil, err
	}
	return &menuRecipeOutput{Body: saved}, nil
}

type usageInput struct {
	From   string `query:"from" format:"date" required:"true"`
	To     string `query:"to" format:"date" required:"true" doc:"The last day"`
	Source string `query:"source" enum:"cafe,reservations" doc:"Both if it is left out"`
}

type usageOutput struct {
	Body StockUsage
}

func (s *Service) handleUsage(ctx context.Context, input *usageInput) (*usageOutput, error) {
	usage, err := s.usage(ctx, input.From, input.To, UsageSource(input.Source))
	if err != nil {
		return nil, err
	}
	return &usageOutput{Body: usage}, nil
}

type recountOutput struct {
	Body UsageRecount
}

func (s *Service) handleRecount(ctx context.Context, input *struct{ Body UsageRecountInput }) (*recountOutput, error) {
	done, err := s.recount(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &recountOutput{Body: done}, nil
}
