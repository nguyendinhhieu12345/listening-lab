import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
async function bootstrap(): Promise<void> { const app=await NestFactory.create(AppModule); app.setGlobalPrefix('api/v1'); app.enableCors({origin:process.env.WEB_ORIGIN??'http://localhost:4200',credentials:true}); app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true})); const port=Number(process.env.API_PORT??3000); await app.listen(port); console.log(`API listening at http://localhost:${port}/api/v1`); }
void bootstrap();
