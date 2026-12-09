import { Router } from "express";
import {
  getDignitaryPhotoHandler,
  getGalleryPhotoHandler,
  getPublicDignitaries,
  getPublicGallery,
  getPublicLinks,
} from "../controllers/websiteContent.controller";

// Public, no login: the home-page dignitaries, the event photo gallery and the footer links.
export const websitePublicRouter = Router();
websitePublicRouter.get("/dignitaries", getPublicDignitaries);
websitePublicRouter.get("/dignitaries/:id/photo", getDignitaryPhotoHandler);
websitePublicRouter.get("/links", getPublicLinks);
websitePublicRouter.get("/gallery", getPublicGallery);
websitePublicRouter.get("/gallery/:id/photo", getGalleryPhotoHandler);
