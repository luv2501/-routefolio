import type { Request, Response } from "express";
import {
  destinationSlugParamsSchema,
  listDestinationsQuerySchema,
} from "./destinations.schema.js";
import { getDestinationBySlug, listDestinations } from "./destinations.service.js";

export async function listDestinationsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const query = listDestinationsQuerySchema.parse(req.query);
  const result = await listDestinations(query);
  res.status(200).json(result);
}

export async function getDestinationBySlugHandler(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = destinationSlugParamsSchema.parse(req.params);
  const destination = await getDestinationBySlug(slug);
  res.status(200).json({ destination });
}
