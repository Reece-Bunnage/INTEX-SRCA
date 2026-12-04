-- Uploaded website photos live with their permission record, not on a
-- deployment's temporary filesystem. Only resized JPEGs are retained.
BEGIN;
CREATE TABLE public.site_photo_image (
  photo_key text NOT NULL REFERENCES public.site_photo(photo_key) ON DELETE CASCADE,
  variant integer NOT NULL CHECK (variant IN (640, 1280)),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 1280),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 1280),
  jpeg_bytes bytea NOT NULL CHECK (octet_length(jpeg_bytes) BETWEEN 1 AND 2500000),
  PRIMARY KEY (photo_key, variant)
);
GRANT SELECT, INSERT ON public.site_photo_image TO srca_app;
COMMIT;
