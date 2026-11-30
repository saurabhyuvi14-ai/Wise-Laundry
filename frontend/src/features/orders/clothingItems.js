/**
 * Built-in copy of the clothing list (same as the server's defaults), used only when the
 * server's list can't be loaded, so customers can always pick clothes and see an estimate.
 * The server recalculates the estimate from its own list when the order is placed.
 */
export const FALLBACK_ITEMS = [
  { id: 'jeans', name: 'Jeans', avgWeightGrams: 500, sort: 1 },
  { id: 'trousers', name: 'Trousers', avgWeightGrams: 350, sort: 2 },
  { id: 'shirt', name: 'Shirt', avgWeightGrams: 250, sort: 3 },
  { id: 'tshirt', name: 'T-shirt', avgWeightGrams: 200, sort: 4 },
  { id: 'shorts', name: 'Shorts', avgWeightGrams: 200, sort: 5 },
  { id: 'kurta', name: 'Kurta', avgWeightGrams: 300, sort: 6 },
  { id: 'bedsheet', name: 'Bedsheet', avgWeightGrams: 700, sort: 7 },
  { id: 'towel', name: 'Towel', avgWeightGrams: 450, sort: 8 },
  { id: 'other', name: 'Other', avgWeightGrams: 300, sort: 9 },
]
