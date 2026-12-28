// Lieux des cartes Valorant, vues de dessus (assets/valorant/top-<carte>.webp, valorant-api.com) : « nom[,autres noms] x y »,
// en millièmes de l'image. Placés à la main : ceux donnés par valorant-api.com tombent à côté sur plusieurs cartes.
// Un lieu commence par son site (A, B, C) ; les autres sont au Mid, sauf CT (Defender Spawn) et Attacker Spawn.
export const PLACES = {
  Abyss: `
A Site 418 138
A Bridge 493 37
A Main 638 171
A Lobby 803 237
A Heaven,Tower 489 255
A Security 261 103
A Secret 193 204
A Link 303 272
A Vent 474 362
Top Mid 316 428
Mid Catwalk 542 451
Mid,Library 451 526
Bottom Mid 566 526
Mid Bend 587 638
B Link 311 662
B Heaven,Tower 292 803
B Site 401 868
B Main 618 822
B Nest,Window 674 905
B Danger,Under 558 974
B Lobby 803 789
CT 75 424
Attacker Spawn 900 424`,
  Ascent: `
A Site 329 138
A Heaven,Rafters 239 168
A Wine 486 82
A Main 484 211
A Lobby 603 263
A Tree 397 313
A Door 395 221
A Garden 263 292
A Short,Vine 321 279
Mid Cubby 463 332
Tiles 579 418
Top Mid 664 388
Bottom Mid,Mid,Courtyard 500 487
Mid Link 524 579
Pizza 309 454
Market 297 507
B Site 272 789
B Main,Lane 411 684
B Lobby 566 697
B Stairs 292 612
B Hut 270 884
CT 125 441
Attacker Spawn 842 566`,
  Bind: `
A Site 725 326
A Heaven,Tower 728 208
A Lamps 583 339
A Teleport 603 409
A Cubby 588 461
A Short 624 507
A Link,Market,Bench 520 589
A Bath,Showers 838 432
A Lobby 770 605
A Exit 914 513
B Site 292 296
B Halls 286 201
B Elbow 155 289
B Garden 245 421
B Hookah,Window,Lab 320 441
B Teleport 155 432
B Long 188 526
B Short 395 513
B Exit 467 441
B Lobby,Fountain 250 625
CT 516 112
Attacker Spawn 587 908`,
  Breeze: `
A Site 842 461
A Main,Shop,Entrance,Cubby 816 632
A Lobby 684 770
A Yellow 770 345
A Halls,Ramp 645 316
A Bridge 697 243
CT 592 105
Arches 382 118
Half Wall,Wall 263 237
B Site 141 292
B Main,Lane,Entrance 145 526
B Ladder,Window 158 645
B Elbow 243 434
B Tunnel,Halls 342 401
B Lobby 434 789
Nest 507 224
Top Mid 447 342
Mid,Pillar 480 507
Bottom Mid 500 678
Cannon 309 579
Doors 645 454
Attacker Spawn 447 895`,
  Corrode: `
A Site 399 191
A Main,Entrance 592 191
A Lobby 691 289
A Yard 482 234
A Pocket 470 116
A Elbow 375 108
A Crane 296 224
A Link 414 395
Bottom Mid 572 493
Mid,Stairs 461 507
Top Mid 388 480
Mid Window 316 487
B Link 399 599
B Lobby 704 658
B Main 579 697
B Entrance 533 803
B Site 401 757
B Heaven,Tower 296 737
B Elbow 316 882
B Arch 184 737
B Hut,Cubby 445 836
CT 86 500
Attacker Spawn 908 500`,
  Fracture: `
A Site 862 507
A Drop 774 428
A Dish 671 270
A Gate 684 147
A Sand,Rope 641 618
A Door 708 697
A Hall 717 763
A Main 826 684
A Link 658 484
B Site 99 526
B Heaven,Tower 125 428
B Arcade 230 355
B Bench 332 261
B Link 345 438
B Generator 289 507
B Tunnel 237 579
B Canteen 312 605
B Main 141 684
B Tree 237 763
CT 505 434
Attacker Spawn 487 816
Upper Spawn 497 121`,
  Haven: `
A Site 411 164
A Heaven,Tower 300 138
A Long 579 184
A Link 289 322
A Short,Sewer 503 384
A Lobby 624 384
A Garden 743 408
Mid Window 675 493
Mid,Courtyard 586 513
Mid Doors,Bottom Mid 624 632
B Site 401 500
B Back 292 495
C Garage 493 629
C Window 418 642
C Link 342 645
C Site 388 842
C Cubby 601 800
C Long,Main 664 849
C Lobby 717 737
CT 141 421
Attacker Spawn 895 513`,
  Icebox: `
A Site 724 789
A Screen,410 697 671
A Rafters,Heaven 767 750
A Nest 526 783
A Pipes 493 743
A Main 461 829
A Belt 399 816
A Lobby 296 803
A Elbow 717 868
Mid,Boiler 674 546
Mid Blue 530 513
Mid Pallet,Ramp 586 618
B Tube 553 470
B Snow Pile 641 428
B Kitchen 707 461
B Hut 776 405
B Back 776 283
B Snowman 746 142
B Hall 680 283
B Site 632 217
B Orange 583 349
B Yellow 461 145
B Cubby 395 226
B Main,Green 428 322
B Garage 355 388
CT 954 566
Attacker Spawn 132 586`,
  Lotus: `
A Site 884 336
A Drop 892 234
A Heaven,Top 805 243
A Stairs 733 322
A Tree 868 461
A Door 832 520
A Main 739 511
A Root 684 608
A Rubble 813 608
A Lobby,Pit 674 724
A Link 599 467
B Site 489 441
B Heaven,Upper 563 362
B Main 454 559
B Pillars 503 645
B Pit,Lobby 507 737
C Site 138 441
C Bend 66 533
C Hall 149 345
C Gravel 329 263
C Link 355 368
C Waterfall 316 441
C Main,Entrance 230 526
C Door 336 559
C Mound 276 625
C Lobby 322 750
CT 579 197
Attacker Spawn 520 822`,
  Pearl: `
A Site 842 309
A Dugout 908 345
A Secret 868 191
A Flowers 704 224
A Link 697 375
A Main 908 526
A Art 684 529
A Lobby,Restaurant 750 671
Mid Connector 629 428
Mid Doors 524 533
Mid,Plaza 546 651
Mid Shops 408 776
Top Mid 553 782
B Site,Hut 184 382
B Heaven,Tower 283 336
B Tunnel 345 296
B Halls 125 296
B Screen,Pillar 68 421
B Link 368 507
B Main,Long,Cubby 86 592
B Ramp 270 750
B Lobby 309 816
CT 566 118
Attacker Spawn 533 882`,
  Split: `
A Site 329 125
A Backsite,Back 221 145
A Main 507 197
A Lobby 650 158
A Rafters 353 263
A Heaven,Tower 289 345
A Screens,Screen,Elbow 155 257
A Ramp,Ramps 467 353
A Sewer 655 322
A Vents,Vent 411 454
Mid,Top Mid 507 533
Bottom Mid 616 546
B Mail 471 599
B Heaven,Tower 418 684
B Stairs 316 614
B Rafters 368 747
B Site 326 822
B Back 263 937
B Alley 213 787
B Main 421 842
B Garage 539 868
B Lobby 684 796
B Link,Market 645 697
CT 142 529
Attacker Spawn 846 546`,
  Summit: `
A Site 918 421
A Garden 789 401
A Main 697 579
A Lobby 684 737
A Door 805 316
A Art 789 261
A Cave 941 247
A Hall 691 237
A Link 642 368
Mid Bend 625 480
Mid,Fountain 507 546
Bottom Mid 484 414
Mid Window 484 322
Mid Tiles 382 603
Top Mid 533 674
B Site 118 322
B Heaven,Tower 155 217
B Drop,Hut 59 237
B Gym 280 191
B Trophy 292 309
B Link 322 411
B Main 178 489
B Lobby 263 632
CT 513 79
Attacker Spawn 489 908`,
  Sunset: `
A Site 822 368
A Main 763 503
A Lobby 757 612
A Elbow 941 401
A Alley 855 184
A Link,Short 704 355
CT 493 72
Top Mid 441 395
Mid,Courtyard 467 500
Tiles 572 566
Bottom Mid 454 625
B Site 118 408
B Market 309 461
B Boba 204 289
B Main 125 618
B Lobby 283 645
Attacker Spawn 539 895`,
}
