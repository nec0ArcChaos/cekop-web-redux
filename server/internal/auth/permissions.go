package auth

import (
	"slices"

	"github.com/danielgtaylor/huma/v2"
)

// Permission is something that an owner can allow a role to do.
type Permission string

const (
	ManageEmployees           Permission = "employees"
	ManageReservations        Permission = "reservations"
	ManageReservationSettings Permission = "reservation_settings"
	ManageProducts            Permission = "products"
	ManagePrices              Permission = "prices"
	RecordSales               Permission = "sales"
	SeeSalesReports           Permission = "sales_reports"
	TakeOrders                Permission = "orders"
	GiveDiscounts             Permission = "discounts"
)

// permissions holds all of them. Owners have every one.
var permissions = []Permission{
	ManageEmployees,
	ManageReservations,
	ManageReservationSettings,
	ManageProducts,
	ManagePrices,
	RecordSales,
	SeeSalesReports,
	TakeOrders,
	GiveDiscounts,
}

// Granted returns what a role may do. The names come from the database.
func Granted(owner bool, names []string) []Permission {
	granted := []Permission{}
	for _, permission := range permissions {
		if owner || slices.Contains(names, string(permission)) {
			granted = append(granted, permission)
		}
	}
	return granted
}

// Schema makes the names known to the apps.
func (Permission) Schema(huma.Registry) *huma.Schema {
	schema := &huma.Schema{Type: huma.TypeString}
	for _, permission := range permissions {
		schema.Enum = append(schema.Enum, string(permission))
	}
	return schema
}
