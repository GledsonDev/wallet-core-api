# Stage 1: Build (Maven Wrapper + Eclipse Temurin 21 JDK)
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app

COPY mvnw ./
COPY .mvn .mvn
COPY pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline

COPY src ./src
RUN ./mvnw -B package -DskipTests -Dquarkus.package.jar.type=fast-jar

# Stage 2: Runtime leve (JRE Alpine, usuário não-root)
FROM eclipse-temurin:21-jre-alpine AS runtime
WORKDIR /app

RUN addgroup -S wallet && adduser -S wallet -G wallet

COPY --from=build --chown=wallet:wallet /app/target/quarkus-app/lib/ ./lib/
COPY --from=build --chown=wallet:wallet /app/target/quarkus-app/*.jar ./
COPY --from=build --chown=wallet:wallet /app/target/quarkus-app/app/ ./app/
COPY --from=build --chown=wallet:wallet /app/target/quarkus-app/quarkus/ ./quarkus/

USER wallet

ENV QUARKUS_PROFILE=prod \
    PORT=8080 \
    JAVA_OPTS_APPEND="-Dquarkus.http.host=0.0.0.0 -XX:MaxRAMPercentage=65.0 -XX:+UseSerialGC -Xss256k -Dfile.encoding=UTF-8"

EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS_APPEND -jar /app/quarkus-run.jar"]
