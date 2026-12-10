# UK CoFID 2021 projection

`cofid-2021.ts` is a compact projection of the official **McCance and Widdowson's
Composition of Foods Integrated Dataset 2021** workbook published by Public Health England.

Source: https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid

The source page is published under the Open Government Licence v3.0, except where otherwise
stated. Luminary retains the original food codes and source link for attribution.

Only these columns from the `1.3 Proximates` worksheet are included:

- food code and food name;
- energy in kcal per 100 g;
- protein, carbohydrate, and fat in grams per 100 g.

Rows start at workbook row 4. Numeric cells are retained as numbers. Values such as `N`, `Tr`,
blank cells, and other non-numeric qualifiers are stored as `null`; they must not be presented as
measured zero. The projection is pinned to the 2021 release and should only be replaced through a
reviewed, versioned import when the publisher releases a newer dataset.
