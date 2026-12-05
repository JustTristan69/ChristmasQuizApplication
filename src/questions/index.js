function getDefaultRounds() {
  return [
    {
      name: 'Ronde 1: Kerstkennis 🎄',
      description: 'Bewijs dat jij niet alleen de kerstboom opknoopt, maar ook de feiten kent!',
      questions: [
        { question: 'Wat vieren christenen met kerst?', options: ['De geboorte van Jezus Christus','De dood van Jezus Christus','De aankondiging van de geboorte van Jezus Christus','De aankomst van de drie wijzen bij Jezus'], correctIndex: 0, timeLimit: 20 },
        { question: 'Waarom leggen mensen cadeautjes onder de kerstboom?', options: ['Als herinnering aan de geschenken die de drie wijzen aan Jezus gaven','Als symbool voor de cadeaus die de kerstman vroeger aan kinderen gaf','Omdat kerst vroeger het traditionele moment was om elkaar nieuwjaarsgeschenken te geven','Als verwijzing naar de geschenken die Jozef en Maria bij de geboorte kregen'], correctIndex: 0, timeLimit: 20 },
        { question: 'Hoe heet de plant waaronder mensen elkaar traditioneel mogen kussen met kerst?', options: ['Hulst','Maretak','Kerstroos','Klimop'], correctIndex: 1, timeLimit: 20 },
        { question: 'Wat wordt traditioneel boven op de kerstboom geplaatst?', options: ['Een engel of een ster','Een bel of een kaars','Een kerstkrans of een hulsttak','Een sneeuwvlok of een rendier'], correctIndex: 0, timeLimit: 20 },
        { question: 'Welk kerstlied wordt afgespeeld? Luister naar het audiofragment.', options: ['Last Christmas','All I Want for Christmas Is You',`Do They Know It's Christmas?`,'Merry Christmas Everyone'], correctIndex: 0, timeLimit: 20, isAudioQuestion: true },
        { question: 'Hoe heet het rendier met de rode neus?', options: ['Dasher','Blitzen','Rudolph','Comet'], correctIndex: 2, timeLimit: 20 },
        { question: 'Hoeveel rendieren trekken de slee van de Kerstman als je Rudolph meetelt?', options: ['6','8','9','12'], correctIndex: 2, timeLimit: 20 },
        { question: 'Wat zit er traditioneel in een kerststol?', options: ['Amandelspijs','Banketbakkersroom','Marsepein','Vanillepudding'], correctIndex: 0, timeLimit: 20 },
        { question: 'Hoe heet de periode van vier zondagen vóór kerst?', options: ['Advent','Epifanie','Kersttijd','Midwinter'], correctIndex: 0, timeLimit: 20 },
        { question: 'Welke kleur had de kerstman vroeger in sommige oude afbeeldingen, voordat rood zijn bekende kleur werd?', options: ['Groen','Paars','Blauw','Zwart'], correctIndex: 0, timeLimit: 20 }
      ]
    }
  ];
}

module.exports = { getDefaultRounds };