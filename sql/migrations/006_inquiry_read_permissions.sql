-- The app reads these links when listing inquiries. Run as a table owner or
-- an account with the SELECT grant option. This targets the existing app role.
GRANT SELECT ON public.inquiry_pillar, public.inquiry_support TO srca_app;
