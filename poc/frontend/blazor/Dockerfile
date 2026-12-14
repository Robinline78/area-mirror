# constructipn page sdk .net
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /app

# projet de base généré par .net on ajoute la bibliothèque de graphes et page
RUN dotnet new blazorwasm --empty --name Poc --output . \
 && dotnet add package Z.Blazor.Diagrams --version 3.0.4.1

COPY App.razor ./

# index.html : biblio graphes a besoin du nom pour le trouver
RUN sed -i \
      -e 's|<html lang="en">|<html lang="fr">|' \
      -e 's|<title>.*</title>|<title>AREA PoC frontend</title>|' \
      -e 's|</head>|    <link rel="stylesheet" href="_content/Z.Blazor.Diagrams/style.min.css" />\n    <link rel="stylesheet" href="_content/Z.Blazor.Diagrams/default.styles.min.css" />\n</head>|' \
      -e '/_framework\/blazor.webassembly/i\    <script src="_content/Z.Blazor.Diagrams/script.min.js"></script>' \
      wwwroot/index.html

# keep la durée du build pour les stats comparatives
RUN mkdir /stats \
 && START=$(date +%s%N) && dotnet publish --configuration Release --output /out \
 && echo "Durée du build : $(( ($(date +%s%N) - START) / 1000000 )) ms" >> /stats/build.txt \
 && echo "Versions : .NET $(dotnet --version), $(dotnet list package | grep -o 'Z.Blazor.Diagrams.*' | awk '{print $1, $NF}')" >> /stats/build.txt \
 && echo "Paquets installés : $(dotnet list package --include-transitive | grep -c '^ *>')" >> /stats/build.txt

# stats files servie par nginx
FROM nginx:1.27-alpine
COPY --from=build /out/wwwroot /usr/share/nginx/html
COPY --from=build /stats /stats
