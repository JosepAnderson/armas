import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import {Armas} from "./armas/armas";

@Component({
  selector: 'app-root',
  imports: [RouterOutlet,Armas],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('armitas');
}
