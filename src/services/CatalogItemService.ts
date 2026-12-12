import { CatalogItem } from "../types";
import { makeCrud } from "./crud";

/** Procedimentos (clínica) e serviços de mão de obra (oficina). */
export const CatalogItemService = makeCrud<CatalogItem>("services", "name");
