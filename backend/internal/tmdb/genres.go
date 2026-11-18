package tmdb

var genreNames = map[int]string{
	28:    "Action",
	12:    "Adventure",
	16:    "Animation",
	35:    "Comedy",
	80:    "Crime",
	99:    "Documentary",
	18:    "Drama",
	10751: "Family",
	14:    "Fantasy",
	36:    "History",
	27:    "Horror",
	10402: "Music",
	9648:  "Mystery",
	10749: "Romance",
	878:   "Science Fiction",
	10770: "TV Movie",
	53:    "Thriller",
	10752: "War",
	37:    "Western",
}

func GenreIDsToNames(ids []int) []string {
	seen := make(map[string]bool)
	var names []string
	for _, id := range ids {
		if name, ok := genreNames[id]; ok && !seen[name] {
			seen[name] = true
			names = append(names, name)
		}
	}
	if names == nil {
		names = []string{}
	}
	return names
}
