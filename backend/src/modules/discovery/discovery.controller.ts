import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/errorHandler.js";
import { getPrisma } from "../../shared/prisma.js";
import { defaultDiscoveryAdapter } from "./discovery.adapter.js";
import {
  discoveryDetailContextQuerySchema,
  discoveryHotelsQuerySchema,
  discoveryItemIdParamsSchema,
  discoveryQuoteRequestSchema,
  discoveryTransportsQuerySchema,
  discoveryWeatherQuerySchema,
} from "./discovery.schema.js";
import { getRoadRouteGeometry, routeGeometryRequestSchema } from "./routing.service.js";
import { getDestinationWeather } from "./weather.service.js";

export async function listDiscoveryHotelsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = discoveryHotelsQuerySchema.parse(req.query);
    const result = await defaultDiscoveryAdapter.searchHotels(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getDiscoveryHotelDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = discoveryItemIdParamsSchema.parse(req.params);
    const ctx = discoveryDetailContextQuerySchema.parse(req.query);
    const hotel = await defaultDiscoveryAdapter.getHotelDetail(id, {
      nights: ctx.nights,
      travelers: ctx.travelers,
    });
    res.status(200).json({ hotel });
  } catch (error) {
    next(error);
  }
}

export async function listDiscoveryTransportsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = discoveryTransportsQuerySchema.parse(req.query);
    const result = await defaultDiscoveryAdapter.searchTransports(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getDiscoveryTransportDetailHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = discoveryItemIdParamsSchema.parse(req.params);
    const ctx = discoveryDetailContextQuerySchema.parse(req.query);
    const transport = await defaultDiscoveryAdapter.getTransportDetail(id, {
      travelers: ctx.travelers,
      roundTrip: ctx.roundTrip,
    });
    res.status(200).json({ transport });
  } catch (error) {
    next(error);
  }
}

export async function discoveryQuoteHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = discoveryQuoteRequestSchema.parse(req.body);
    const quote = await defaultDiscoveryAdapter.computeSelectionQuote(input);
    res.status(200).json({ quote });
  } catch (error) {
    next(error);
  }
}

export async function getDiscoveryWeatherHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = discoveryWeatherQuerySchema.parse(req.query);
    const prisma = getPrisma();
    const dest = await prisma.destination.findFirst({
      where: { slug: query.slug, isActive: true },
      select: { slug: true, name: true, lat: true, lng: true },
    });

    if (!dest) {
      throw new AppError(
        404,
        "DESTINATION_NOT_FOUND",
        `Destination '${query.slug}' could not be found.`
      );
    }

    const weather = await getDestinationWeather({
      slug: dest.slug,
      name: dest.name,
      lat: dest.lat,
      lng: dest.lng,
      startDate: query.startDate,
      endDate: query.endDate,
    });
    res.status(200).json({ weather });
  } catch (error) {
    next(error);
  }
}

export async function postDiscoveryRouteGeometryHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = routeGeometryRequestSchema.parse(req.body);
    const route = await getRoadRouteGeometry(input);
    res.status(200).json({ route });
  } catch (error) {
    next(error);
  }
}
