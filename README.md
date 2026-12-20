# Floraste

Floraste is a flower shop website built on nopCommerce 5.00.2. This repository contains the customized nopCommerce source used by the project.

## Run locally

Open `src/NopCommerce.sln` in Visual Studio or build the solution with the .NET SDK version specified in `global.json`. Configure the local database and environment settings in `src/Presentation/Nop.Web/App_Data/appsettings.json` before starting the web app. Keep local credentials and data-protection keys out of source control.

The bouquet image-generation workflow uses a local ComfyUI installation when available; the rest of the shop can run without it.
