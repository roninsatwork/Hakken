/** Google's word for a product with no category, and the key of the menu's choice for them all. */
export const NO_CATEGORY = "(not set)";

/** A product's category as a menu lists it: none where it's blank, or Google has only a word in brackets for it. */
export const productCategoryOf = (row: { category: string }): string => (row.category && !/^\(.*\)$/.test(row.category) ? row.category : NO_CATEGORY);
