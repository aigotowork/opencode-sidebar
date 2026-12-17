import { createContext, useContext } from "react"
import type { MediaViewerTarget } from "./MediaViewer"

export const MediaGalleryContext = createContext<readonly MediaViewerTarget[]>([])

export function useMediaGallery(): readonly MediaViewerTarget[] {
  return useContext(MediaGalleryContext)
}
